/**
 * GET  /api/blog/[slug]/comments — visible comments (+ the viewer's own held ones), newest first
 * POST /api/blog/[slug]/comments — { content, parentId? } members only; may be held for review
 */
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@riocut/db';
import { maskProfanity, screenComment } from '@riocut/services';

const MAX = 2000;
const author = { select: { id: true, name: true } }; // never expose emails publicly

async function viewerId() {
    const s = await auth();
    return ((s?.user as { id?: string } | undefined)?.id) ?? null;
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const { slug } = await params;
    const post = await prisma.blogPost.findUnique({ where: { slug }, select: { id: true } });
    if (!post) return NextResponse.json({ error: 'Blog post not found' }, { status: 404 });
    const me = await viewerId();
    const seen = me ? { OR: [{ status: 'visible' }, { userId: me }] } : { status: 'visible' };
    const comments = await prisma.blogComment.findMany({
        where: { postId: post.id, parentId: null, ...seen },
        include: { user: author, replies: { where: seen, include: { user: author }, orderBy: { createdAt: 'asc' } } },
        orderBy: { createdAt: 'desc' },
        take: 200,
    });
    const dto = (c: (typeof comments)[number] | (typeof comments)[number]['replies'][number]) => ({
        id: c.id, content: c.content, createdAt: c.createdAt, user: { name: c.user.name },
        mine: c.userId === me, pending: c.status === 'pending',
    });
    return NextResponse.json({ comments: comments.map((c) => ({ ...dto(c), replies: c.replies.map(dto) })) });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
    const me = await viewerId();
    if (!me) return NextResponse.json({ error: 'Sign in to comment' }, { status: 401 });
    const { slug } = await params;
    const body = await req.json().catch(() => ({}));
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (!content) return NextResponse.json({ error: 'Write something first' }, { status: 400 });
    if (content.length > MAX) return NextResponse.json({ error: `Keep it under ${MAX} characters` }, { status: 400 });

    const post = await prisma.blogPost.findUnique({ where: { slug }, select: { id: true } });
    if (!post) return NextResponse.json({ error: 'Blog post not found' }, { status: 404 });
    let parentId: string | null = null;
    if (body.parentId) {
        const parent = await prisma.blogComment.findUnique({ where: { id: String(body.parentId) }, select: { postId: true, parentId: true, id: true } });
        if (!parent || parent.postId !== post.id) return NextResponse.json({ error: 'Parent comment not found' }, { status: 404 });
        parentId = parent.parentId ?? parent.id;
    }
    const status = await screenComment(content, { isGuest: false }, async () => !!(await prisma.blogComment.findFirst({ where: { userId: me, status: 'visible' }, select: { id: true } })));
    const c = await prisma.blogComment.create({ data: { postId: post.id, userId: me, content: maskProfanity(content), parentId, status }, include: { user: author } });
    return NextResponse.json({ comment: { id: c.id, content: c.content, createdAt: c.createdAt, user: { name: c.user.name }, mine: true, pending: status === 'pending', replies: [] }, held: status === 'pending' }, { status: 201 });
}
