import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { postData } from '@/lib/blog';

/** GET ?status=&category=&search=&sort=&page= */
export async function GET(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const q = req.nextUrl.searchParams;
    const status = q.get('status');
    const category = q.get('category');
    const search = (q.get('search') ?? '').trim().slice(0, 100);
    const sort = q.get('sort') ?? 'updated';
    const page = Math.max(1, Number(q.get('page')) || 1);
    const where: Prisma.BlogPostWhereInput = {
        ...(status && { status }),
        ...(category && { category }),
        ...(search && { OR: [{ title: { contains: search, mode: 'insensitive' } }, { mediaTitle: { contains: search, mode: 'insensitive' } }, { slug: { contains: search, mode: 'insensitive' } }] }),
    };
    const orderBy: Prisma.BlogPostOrderByWithRelationInput =
        sort === 'views' ? { viewCount: 'desc' } : sort === 'published' ? { publishedAt: { sort: 'desc', nulls: 'last' } } : { updatedAt: 'desc' };
    const [posts, total, byStatus] = await Promise.all([
        prisma.blogPost.findMany({
            where, orderBy, skip: (page - 1) * 25, take: 25,
            select: { id: true, slug: true, title: true, status: true, category: true, featuredImage: true, mediaTitle: true, mediaPosterPath: true, viewCount: true, readingTime: true, publishedAt: true, updatedAt: true, author: { select: { name: true } }, _count: { select: { comments: true, likes: true } } },
        }),
        prisma.blogPost.count({ where }),
        prisma.blogPost.groupBy({ by: ['status'], _count: true }),
    ]);
    return NextResponse.json({ posts, total, page, pages: Math.max(1, Math.ceil(total / 25)), counts: Object.fromEntries(byStatus.map((s) => [s.status, s._count])) });
}

export async function POST(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const body = await req.json().catch(() => ({}));
    try {
        const d = await postData({ status: 'draft', content: '', ...body });
        const post = await prisma.blogPost.create({
            data: { ...(d as Prisma.BlogPostUncheckedCreateInput), excerpt: (d.excerpt as string) ?? '', authorId: session.user.id },
            select: { id: true, slug: true, status: true, title: true },
        });
        await audit(session, post.status === 'published' ? 'post.publish' : 'post.create', { type: 'post', id: post.id }, `${post.status === 'published' ? 'Published' : 'Drafted'} “${post.title}”`);
        return NextResponse.json(post, { status: 201 });
    } catch (e) {
        return NextResponse.json({ error: (e as Error).message }, { status: 400 });
    }
}
