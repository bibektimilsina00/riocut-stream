import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { reportComment } from '@riocut/services';
import { emitComment } from '@riocut/realtime/commentBus';
import { prisma } from '@riocut/db';

export const runtime = 'nodejs';

/** POST /api/match-comments/:id/report { reason, guestId? } — one report per viewer. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const session = (await auth()) as { user?: { id?: string } } | null;
    const body = await req.json().catch(() => ({}));
    const gid = typeof body.guestId === 'string' ? body.guestId.trim().slice(0, 64) : '';
    const reporterKey = session?.user?.id ?? (gid ? `guest:${gid}` : '');
    if (!reporterKey) return NextResponse.json({ error: 'Missing identity' }, { status: 401 });
    try {
        const r = await reportComment('match', id, reporterKey, String(body.reason ?? ''));
        if (r.hidden) {
            const c = await prisma.matchComment.findUnique({ where: { id }, select: { matchKey: true } });
            if (c) emitComment(c.matchKey, 'comment:deleted', { id });
        }
        return NextResponse.json({ ok: true });
    } catch (e) {
        return NextResponse.json({ error: (e as Error).message }, { status: 400 });
    }
}
