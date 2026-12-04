import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { breakdowns, content, events, funnel, heatmap, kpis, parseQuery, people, product, retention, series } from '@/lib/analytics';

export const dynamic = 'force-dynamic';

/** Full analytics report for one range (+ the previous period of equal length for trends). */
export async function GET(request: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;

    let q;
    try {
        q = parseQuery(new URL(request.url).searchParams);
    } catch {
        return NextResponse.json({ error: 'Invalid date range' }, { status: 400 });
    }
    const span = q.to.getTime() - q.from.getTime();
    const prevFrom = new Date(q.from.getTime() - span);

    try {
        const [current, previous, timeseries, breakdown, eventRows, contentData, funnelRows, cohorts, heat, peopleData, productData] = await Promise.all([
            kpis(q), kpis(q, prevFrom, q.from), series(q), breakdowns(q), events(q), content(q), funnel(q), retention(q), heatmap(q), people(q), product(q),
        ]);
        return NextResponse.json({
            range: { from: q.from.toISOString(), to: q.to.toISOString(), tz: q.tz, app: q.app, filters: q.filters },
            kpis: { current, previous },
            timeseries,
            breakdown,
            events: eventRows,
            content: contentData,
            funnel: funnelRows,
            retention: cohorts,
            heatmap: heat,
            people: peopleData,
            product: productData,
        });
    } catch (e) {
        console.error('[admin analytics] failed', e);
        return NextResponse.json({ error: 'Analytics query failed' }, { status: 500 });
    }
}
