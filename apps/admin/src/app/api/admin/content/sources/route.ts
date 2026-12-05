import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { uptime } from '@/lib/health';
import { audit } from '@/lib/audit';
import { parseVideoProvider } from '@/lib/video-providers';

/** Movie servers, with how often they actually loaded for viewers in the last 7 days. */
export async function GET() {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const since = new Date(Date.now() - 7 * 864e5);
    const [providers, reports] = await Promise.all([
        prisma.videoProvider.findMany({ orderBy: { sortOrder: 'asc' } }),
        prisma.videoProviderReport.groupBy({ by: ['providerSlug', 'reason'], where: { createdAt: { gte: since } }, _count: { _all: true } }),
    ]);
    const stats = new Map<string, { ok: number; total: number }>();
    for (const r of reports) {
        const s = stats.get(r.providerSlug) ?? { ok: 0, total: 0 };
        s.total += r._count._all; if (r.reason === 'ok') s.ok += r._count._all;
        stats.set(r.providerSlug, s);
    }
    const up = await uptime();
    const pct = (t: string) => { const u = up.get(t); return u ? Math.round((u.up / u.total) * 1000) / 10 : null; };
    return NextResponse.json({ providers: providers.map((p) => ({ ...p, plays7d: stats.get(p.slug)?.total ?? 0, ok7d: stats.get(p.slug)?.ok ?? 0, uptime24h: pct(`vp:${p.slug}`) })) });
}

export async function POST(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const r = parseVideoProvider(await req.json().catch(() => ({})));
    if (r.error) return NextResponse.json({ error: r.error }, { status: 400 });
    const max = await prisma.videoProvider.aggregate({ _max: { sortOrder: true } });
    try {
        const p = await prisma.$transaction(async (tx) => {
            if (r.data!.isDefault) await tx.videoProvider.updateMany({ data: { isDefault: false } });
            return tx.videoProvider.create({ data: { ...(r.data as { name: string; slug: string; baseUrl: string; quality: string; movieTemplate: string; tvTemplate: string }), sortOrder: (max._max.sortOrder ?? -1) + 1 } });
        });
        await audit(session, 'video.provider.create', { type: 'videoProvider', id: p.id }, `Added movie server ${p.name}`);
        return NextResponse.json({ provider: p }, { status: 201 });
    } catch (e) {
        if ((e as { code?: string }).code === 'P2002') return NextResponse.json({ error: 'A server with that name or slug already exists' }, { status: 409 });
        throw e;
    }
}

/** PATCH { order: string[] } saves the fallback order in one transaction. */
export async function PATCH(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { order } = await req.json().catch(() => ({}));
    if (!Array.isArray(order) || !order.length) return NextResponse.json({ error: 'order required' }, { status: 400 });
    await prisma.$transaction(order.map((id: string, i: number) => prisma.videoProvider.update({ where: { id: String(id) }, data: { sortOrder: i } })));
    await audit(session, 'video.provider.reorder', { type: 'videoProvider' }, `Reordered ${order.length} movie servers`);
    return NextResponse.json({ ok: true });
}
