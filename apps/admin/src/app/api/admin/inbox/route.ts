import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { getInbox } from '@/lib/inbox';

/** GET ?count=1 for the sidebar badge. */
export async function GET(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const items = await getInbox();
    if (req.nextUrl.searchParams.get('count')) return NextResponse.json({ open: items.length });
    return NextResponse.json({ items });
}

/** POST { key, action: 'dismiss' | 'disable' | 'delete' | 'keep', note? } */
export async function POST(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { key, action, note } = await req.json().catch(() => ({}));
    if (typeof key !== 'string' || !/^(vp|sp|lang|hc|an|cr):/.test(key)) return NextResponse.json({ error: 'Unknown item' }, { status: 400 });

    if (action === 'delete' || action === 'keep') {
        // Reported comment: delete it, or keep it (visible again, reports cleared).
        const [, type, id] = key.split(':');
        if (type !== 'match' && type !== 'blog') return NextResponse.json({ error: 'Unknown item' }, { status: 400 });
        const model = type === 'match' ? prisma.matchComment : prisma.blogComment;
        if (action === 'delete') await (model as typeof prisma.matchComment).deleteMany({ where: { id } });
        else await (model as typeof prisma.matchComment).updateMany({ where: { id }, data: { status: 'visible' } });
        await prisma.commentReport.deleteMany({ where: { type, commentId: id } });
        await audit(session, action === 'delete' ? 'comment.delete' : 'comment.keep', { type: 'comment', id }, action === 'delete' ? 'Deleted a reported comment' : 'Kept a reported comment');
        return NextResponse.json({ ok: true });
    }
    if (action === 'disable') {
        const [kind0, ...rest] = key.split(':');
        const hc = kind0 === 'hc';
        const kind = hc ? rest[0] : kind0;
        const name = (hc ? rest.slice(1) : rest).join(':');
        if (kind === 'vp') {
            const p = await prisma.videoProvider.update({ where: { slug: name }, data: { isEnabled: false } }).catch(() => null);
            if (!p) return NextResponse.json({ error: 'Server not found' }, { status: 404 });
            await audit(session, 'provider.disable', { type: 'provider', id: p.id }, `Disabled ${p.name} from the Inbox`);
        } else if (kind === 'sp') {
            const p = await prisma.sportsProviderConfig.update({ where: { name }, data: { isEnabled: false } }).catch(() => null);
            if (!p) return NextResponse.json({ error: 'Provider not found' }, { status: 404 });
            await audit(session, 'sports.provider.disable', { type: 'sportsProvider', id: p.id }, `Disabled ${p.name} from the Inbox`);
        } else return NextResponse.json({ error: 'Nothing to disable' }, { status: 400 });
    } else if (action !== 'dismiss') return NextResponse.json({ error: 'Unknown action' }, { status: 400 });

    const n = typeof note === 'string' ? note.slice(0, 200) : null;
    await prisma.inboxDismissal.upsert({ where: { key }, create: { key, dismissedBy: session.user.email, note: n }, update: { dismissedAt: new Date(), dismissedBy: session.user.email, note: n } });
    if (action === 'dismiss') await audit(session, 'inbox.dismiss', { type: 'inbox', id: key }, `Dismissed ${key}`);
    return NextResponse.json({ ok: true });
}
