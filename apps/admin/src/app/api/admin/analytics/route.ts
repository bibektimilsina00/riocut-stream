import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { annotations } from '@/lib/anomalies';
import { breakdowns, content, events, funnel, heatmap, kpis, parseQuery, people, product, retention, series, speed } from '@/lib/analytics';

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
        const [current, previous, timeseries, prevSeries, notes, breakdown, eventRows, contentData, funnelRows, cohorts, heat, peopleData, productData, speedData] = await Promise.all([
            kpis(q), kpis(q, prevFrom, q.from), series(q), series({ ...q, from: prevFrom, to: q.from }), annotations(q.from, q.to), breakdowns(q), events(q), content(q), funnel(q), retention(q), heatmap(q), people(q), product(q), speed(q),
        ]);
        return NextResponse.json({
            range: { from: q.from.toISOString(), to: q.to.toISOString(), tz: q.tz, app: q.app, filters: q.filters },
            kpis: { current, previous },
            // previous period, same length, aligned by position so the chart can overlay it
            timeseries: { ...timeseries, previous: prevSeries.points.slice(-timeseries.points.length) },
            annotations: notes,
            breakdown,
            events: eventRows,
            content: contentData,
            funnel: funnelRows,
            retention: cohorts,
            heatmap: heat,
            people: peopleData,
            product: productData,
            speed: speedData,
        });
    } catch (e) {
        console.error('[admin analytics] failed', e);
        return NextResponse.json({ error: 'Analytics query failed' }, { status: 500 });
    }
}
