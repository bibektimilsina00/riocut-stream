import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { getAllChannels } from '@riocut/services';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';

/** GET ?search=&category=&filter=all|pinned|hidden&page= — iptv-org channels merged with admin overrides. */
export async function GET(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const q = req.nextUrl.searchParams;
    const search = (q.get('search') ?? '').trim().toLowerCase();
    const category = q.get('category') ?? '';
    const filter = q.get('filter') ?? 'all';
    const page = Math.max(1, Number(q.get('page')) || 1);

    const [channels, rows] = await Promise.all([getAllChannels(), prisma.tvChannelOverride.findMany()]);
    const ov = new Map(rows.map((r) => [r.channelId, r]));

    let list = channels.map((c) => {
        const o = ov.get(c.id);
        return { id: c.id, name: c.name, logo: c.logo, country: c.country?.name ?? null, flag: c.country?.flag ?? null, categories: c.categories, streams: c.streams.length, hidden: !!o?.hidden, pinned: !!o?.pinned, sortOrder: o?.sortOrder ?? null, note: o?.note ?? null };
    });
    if (filter === 'pinned') list = list.filter((c) => c.pinned).sort((a, b) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9));
    if (filter === 'hidden') list = list.filter((c) => c.hidden);
    if (category) list = list.filter((c) => c.categories.includes(category));
    if (search) list = list.filter((c) => c.name.toLowerCase().includes(search) || c.id.toLowerCase().includes(search) || c.country?.toLowerCase().includes(search));

    const categories = [...new Set(channels.flatMap((c) => c.categories))].sort();
    const per = filter === 'pinned' ? 500 : 50;
    return NextResponse.json({
        channels: list.slice((page - 1) * per, page * per),
        total: list.length, page, pages: Math.max(1, Math.ceil(list.length / per)),
        counts: { all: channels.length, pinned: rows.filter((r) => r.pinned).length, hidden: rows.filter((r) => r.hidden).length },
        categories,
    });
}

/** PATCH { channelId, name, hidden?, pinned?, note? }  or  { order: string[] } to reorder pinned channels. */
export async function PATCH(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const body = await req.json().catch(() => ({}));

    if (Array.isArray(body.order)) {
        const ids = body.order.map(String).slice(0, 500);
        await prisma.$transaction(ids.map((channelId: string, i: number) => prisma.tvChannelOverride.update({ where: { channelId }, data: { sortOrder: i, updatedBy: session.user.id } })));
        await audit(session, 'tv.reorder', { type: 'tvChannel' }, `Reordered ${ids.length} pinned channels`);
        return NextResponse.json({ ok: true });
    }

    const channelId = String(body.channelId ?? '');
    if (!channelId) return NextResponse.json({ error: 'channelId required' }, { status: 400 });
    const data: { hidden?: boolean; pinned?: boolean; note?: string | null; sortOrder?: number | null } = {};
    for (const k of ['hidden', 'pinned'] as const) {
        if (body[k] === undefined) continue;
        if (typeof body[k] !== 'boolean') return NextResponse.json({ error: `${k} must be true or false` }, { status: 400 });
        data[k] = body[k];
    }
    if (body.note !== undefined) data.note = String(body.note).slice(0, 200) || null;
    if (data.pinned) data.sortOrder = (await prisma.tvChannelOverride.count({ where: { pinned: true } }));
    if (data.pinned === false) data.sortOrder = null;

    const row = await prisma.tvChannelOverride.upsert({ where: { channelId }, create: { channelId, ...data, updatedBy: session.user.id }, update: { ...data, updatedBy: session.user.id } });
    if (!row.hidden && !row.pinned && !row.note) await prisma.tvChannelOverride.delete({ where: { channelId } });

    const name = String(body.name ?? channelId).slice(0, 100);
    const what = data.hidden !== undefined ? (data.hidden ? 'Hid' : 'Unhid') : data.pinned !== undefined ? (data.pinned ? 'Pinned' : 'Unpinned') : 'Noted';
    await audit(session, `tv.${what.toLowerCase()}`, { type: 'tvChannel', id: channelId }, `${what} ${name}`);
    return NextResponse.json({ ok: true });
}
