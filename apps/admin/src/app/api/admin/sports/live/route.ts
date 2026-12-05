import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { listLiveMatches } from '@riocut/services';
import { requireAdminAuth } from '@/lib/admin-auth';
import { matchTitles } from '@/lib/match-titles';

export const dynamic = 'force-dynamic';

const WINDOWS: Record<string, number> = { '24h': 864e5, '7d': 7 * 864e5, '30d': 30 * 864e5 };

/** GET ?window=24h|7d|30d — who's watching now, plus broken-stream reports over the window. */
export async function GET(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const w = req.nextUrl.searchParams.get('window') ?? '24h';
    const where = { createdAt: { gte: new Date(Date.now() - (WINDOWS[w] ?? WINDOWS['24h'])) }, reason: { not: 'ok' } };

    const [live, byProvider, byReason, byMatch, byCountry, total] = await Promise.all([
        listLiveMatches(),
        prisma.sportsSourceReport.groupBy({ by: ['providerName'], where, _count: { _all: true }, orderBy: { _count: { providerName: 'desc' } } }),
        prisma.sportsSourceReport.groupBy({ by: ['reason'], where, _count: { _all: true } }),
        prisma.sportsSourceReport.groupBy({ by: ['matchKey'], where, _count: { _all: true }, orderBy: { _count: { matchKey: 'desc' } }, take: 15 }),
        prisma.sportsSourceReport.groupBy({ by: ['country'], where: { ...where, country: { not: null } }, _count: { _all: true }, orderBy: { _count: { country: 'desc' } }, take: 10 }),
        prisma.sportsSourceReport.count({ where }),
    ]);
    const titles = await matchTitles([...live.map((m) => m.matchKey), ...byMatch.map((m) => m.matchKey)]);
    const name = (k: string) => titles.get(k) ?? null;

    return NextResponse.json({
        live: live.map((m) => ({ matchKey: m.matchKey, viewers: m.viewers, title: name(m.matchKey) })),
        watching: live.reduce((a, m) => a + m.viewers, 0),
        reports: {
            window: w, total,
            byProvider: byProvider.map((r) => ({ name: r.providerName, count: r._count._all })),
            byReason: byReason.map((r) => ({ reason: r.reason, count: r._count._all })),
            byMatch: byMatch.map((r) => ({ matchKey: r.matchKey, title: name(r.matchKey), count: r._count._all })),
            byCountry: byCountry.map((r) => ({ country: r.country!, count: r._count._all })),
        },
    });
}
