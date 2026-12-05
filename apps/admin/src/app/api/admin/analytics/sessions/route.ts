import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { journeys, parseQuery, sessionEvents, sessions, type SessionKind } from '@/lib/analytics';

export const dynamic = 'force-dynamic';

/**
 * GET ?id=<sessionId>                  — one session's timeline
 * GET ?view=journeys&from=/movie/:id   — common paths, and where people go after a page
 * GET ?page=&kind=all|played|bounced|members — recent sessions
 * (all take the usual range/app/filter params)
 */
export async function GET(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const sp = req.nextUrl.searchParams;
    const id = sp.get('id');
    if (id) return NextResponse.json(await sessionEvents(id.slice(0, 100)));
    let q;
    try { q = parseQuery(sp); } catch { return NextResponse.json({ error: 'Invalid date range' }, { status: 400 }); }
    try {
        if (sp.get('view') === 'journeys') return NextResponse.json(await journeys(q, sp.get('from')?.slice(0, 300)));
        const kind = (['played', 'bounced', 'members'].includes(sp.get('kind') ?? '') ? sp.get('kind') : 'all') as SessionKind;
        return NextResponse.json(await sessions(q, Math.max(1, Number(sp.get('page')) || 1), kind));
    } catch (e) {
        console.error('[admin sessions] failed', e);
        return NextResponse.json({ error: 'Query failed' }, { status: 500 });
    }
}
