import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { APPS, realtime } from '@/lib/analytics';

export const dynamic = 'force-dynamic';

/** Who is on the sites right now (last 5 minutes) + the last 30 minutes of activity. */
export async function GET(request: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const app = new URL(request.url).searchParams.get('app');
    try {
        return NextResponse.json(await realtime(app && (APPS as readonly string[]).includes(app) ? app : null));
    } catch (e) {
        console.error('[admin analytics realtime] failed', e);
        return NextResponse.json({ error: 'Realtime query failed' }, { status: 500 });
    }
}
