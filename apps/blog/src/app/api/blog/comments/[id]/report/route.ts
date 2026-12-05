import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { reportComment } from '@riocut/services';

/** POST /api/blog/comments/:id/report { reason } — members only, one report per member. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const s = await auth();
    const me = (s?.user as { id?: string } | undefined)?.id;
    if (!me) return NextResponse.json({ error: 'Sign in to report' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    try {
        await reportComment('blog', (await params).id, me, String(body.reason ?? ''));
        return NextResponse.json({ ok: true });
    } catch (e) {
        return NextResponse.json({ error: (e as Error).message }, { status: 400 });
    }
}
