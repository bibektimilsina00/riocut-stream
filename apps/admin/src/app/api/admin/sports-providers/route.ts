import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { uptime } from '@/lib/health';
import { audit } from '@/lib/audit';
import { parseSportsProvider } from '@/lib/sports-providers';

/** Providers with their last-24h report counts (from viewers’ players). */
export async function GET() {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const since = new Date(Date.now() - 864e5);
    const [providers, reports] = await Promise.all([
        prisma.sportsProviderConfig.findMany({ orderBy: { sortOrder: 'asc' }, select: { id: true, kind: true, name: true, baseUrl: true, isEnabled: true, sortOrder: true, lastChecked: true, lastResponseTime: true, lastStatus: true } }),
        prisma.sportsSourceReport.groupBy({ by: ['providerName'], where: { createdAt: { gte: since } }, _count: { _all: true } }),
    ]);
    const rep = new Map(reports.map((r) => [r.providerName, r._count._all]));
    const up = await uptime();
    const pct = (t: string) => { const u = up.get(t); return u ? Math.round((u.up / u.total) * 1000) / 10 : null; };
    return NextResponse.json({ providers: providers.map((p) => ({ ...p, reports24h: rep.get(p.name) ?? 0, uptime24h: pct(`sp:${p.name}`) })) });
}

export async function POST(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const r = parseSportsProvider(await req.json().catch(() => ({})));
    if (r.error) return NextResponse.json({ error: r.error }, { status: 400 });
    const max = await prisma.sportsProviderConfig.aggregate({ _max: { sortOrder: true } });
    try {
        const p = await prisma.sportsProviderConfig.create({ data: { ...(r.data as { kind: string; name: string }), sortOrder: (max._max.sortOrder ?? -1) + 1 } });
        await audit(session, 'sports.provider.create', { type: 'sportsProvider', id: p.id }, `Added sports provider ${p.name} (${p.kind})`);
        return NextResponse.json({ provider: p }, { status: 201 });
    } catch (e) {
        if ((e as { code?: string }).code === 'P2002') return NextResponse.json({ error: 'A provider with that name already exists' }, { status: 409 });
        throw e;
    }
}

/** PATCH { order: string[] } saves a new priority order in one transaction. */
export async function PATCH(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { order } = await req.json().catch(() => ({}));
    if (!Array.isArray(order) || !order.length) return NextResponse.json({ error: 'order required' }, { status: 400 });
    await prisma.$transaction(order.map((id: string, i: number) => prisma.sportsProviderConfig.update({ where: { id: String(id) }, data: { sortOrder: i } })));
    await audit(session, 'sports.provider.reorder', { type: 'sportsProvider' }, `Reordered ${order.length} sports providers`);
    return NextResponse.json({ ok: true });
}
