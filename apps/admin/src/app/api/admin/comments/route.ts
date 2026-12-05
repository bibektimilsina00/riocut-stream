import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { matchTitles } from '@/lib/match-titles';

const LIMIT = 50;
type Row = { id: string; content: string; createdAt: Date; isReply: boolean; status: string; reports: number; author: { id: string | null; name: string; email: string | null; guest: boolean }; where: { label: string; href: string | null } };

const SPORTS = process.env.SPORTS_URL ?? (process.env.NODE_ENV === 'production' ? 'https://sports.riocut.com' : 'http://localhost:5556');
const BLOG = process.env.BLOG_URL ?? (process.env.NODE_ENV === 'production' ? 'https://blog.riocut.com' : 'http://localhost:4444');

/**
 * GET ?type=match|blog&status=all|pending|reported&search=&page= — newest first.
 * Search matches text, author name/email, and post title / match key.
 */
export async function GET(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const sp = req.nextUrl.searchParams;
    const type = sp.get('type') === 'blog' ? 'blog' : 'match';
    const page = Math.max(1, Number(sp.get('page')) || 1);
    const q = sp.get('search')?.trim();
    const ci = (v: string) => ({ contains: v, mode: 'insensitive' as const });
    const user = q ? { user: { OR: [{ name: ci(q) }, { email: ci(q) }] } } : {};
    const st = sp.get('status');
    const reportedIds = st === 'reported' ? (await prisma.commentReport.findMany({ where: { type }, distinct: ['commentId'], select: { commentId: true } })).map((r) => r.commentId) : null;
    const scope = st === 'pending' ? { status: 'pending' } : reportedIds ? { id: { in: reportedIds } } : {};

    let rows: Row[], total: number;
    if (type === 'blog') {
        const where = { ...scope, ...(q ? { OR: [{ content: ci(q) }, user, { post: { title: ci(q) } }] } : {}) };
        const [items, n] = await Promise.all([
            prisma.blogComment.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * LIMIT, take: LIMIT, include: { user: { select: { id: true, name: true, email: true } }, post: { select: { title: true, slug: true } } } }),
            prisma.blogComment.count({ where }),
        ]);
        total = n;
        rows = items.map((c) => ({ id: c.id, content: c.content, createdAt: c.createdAt, isReply: !!c.parentId, status: c.status, reports: 0, author: { id: c.user.id, name: c.user.name ?? c.user.email, email: c.user.email, guest: false }, where: { label: c.post.title, href: `${BLOG}/blog/${c.post.slug}` } }));
    } else {
        const where = { ...scope, ...(q ? { OR: [{ content: ci(q) }, { authorName: ci(q) }, user, { matchKey: ci(q) }] } : {}) };
        const [items, n] = await Promise.all([
            prisma.matchComment.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * LIMIT, take: LIMIT, include: { user: { select: { id: true, email: true } } } }),
            prisma.matchComment.count({ where }),
        ]);
        total = n;
        const titles = await matchTitles(items.map((c) => c.matchKey));
        rows = items.map((c) => ({ id: c.id, content: c.content, createdAt: c.createdAt, isReply: !!c.parentId, status: c.status, reports: 0, author: { id: c.user?.id ?? null, name: c.authorName, email: c.user?.email ?? null, guest: c.isGuest }, where: { label: titles.get(c.matchKey) ?? c.matchKey, href: `${SPORTS}/match/${c.matchKey.replace(':', '/')}` } }));
    }
    const rc = new Map((await prisma.commentReport.groupBy({ by: ['commentId'], where: { type, commentId: { in: rows.map((r) => r.id) } }, _count: { _all: true } })).map((r) => [r.commentId, r._count._all]));
    for (const r of rows) r.reports = rc.get(r.id) ?? 0;
    const model = type === 'blog' ? prisma.blogComment : prisma.matchComment;
    const [blog, match, pending, reported] = await Promise.all([
        prisma.blogComment.count(), prisma.matchComment.count(),
        (model as typeof prisma.matchComment).count({ where: { status: 'pending' } }),
        prisma.commentReport.findMany({ where: { type }, distinct: ['commentId'], select: { commentId: true } }).then((x) => x.length),
    ]);
    return NextResponse.json({ type, rows, total, page, pages: Math.max(1, Math.ceil(total / LIMIT)), counts: { blog, match, pending, reported } });
}

/** POST { type, ids, action?: 'delete' | 'approve' } — delete (with replies), or approve held/reported comments. */
export async function POST(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { type, ids, action = 'delete' } = await req.json().catch(() => ({}));
    if (!Array.isArray(ids) || !ids.length || ids.length > 200) return NextResponse.json({ error: 'ids required (max 200)' }, { status: 400 });
    const where = { id: { in: ids.map(String) } };
    const t = type === 'blog' ? 'blog' : 'match';
    await prisma.commentReport.deleteMany({ where: { type: t, commentId: { in: ids.map(String) } } });
    if (action === 'approve') {
        const { count } = t === 'blog' ? await prisma.blogComment.updateMany({ where, data: { status: 'visible' } }) : await prisma.matchComment.updateMany({ where, data: { status: 'visible' } });
        await audit(session, 'comment.approve', { type: t === 'blog' ? 'blogComment' : 'matchComment' }, `Approved ${count} ${t} comment${count === 1 ? '' : 's'}`);
        return NextResponse.json({ count });
    }
    const { count } = type === 'blog' ? await prisma.blogComment.deleteMany({ where }) : await prisma.matchComment.deleteMany({ where });
    await audit(session, 'comment.delete', { type: type === 'blog' ? 'blogComment' : 'matchComment' }, `Deleted ${count} ${type === 'blog' ? 'blog' : 'match'} comment${count === 1 ? '' : 's'}`);
    return NextResponse.json({ count });
}
