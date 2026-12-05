import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { postData } from '@/lib/blog';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const post = await prisma.blogPost.findUnique({ where: { id }, include: { author: { select: { name: true, email: true } }, _count: { select: { comments: true, likes: true } } } });
    if (!post) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    return NextResponse.json(post);
}

/** PATCH with any editor fields. `updatedAt` from the editor guards against overwriting someone else’s newer save. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const existing = await prisma.blogPost.findUnique({ where: { id }, select: { id: true, title: true, status: true, publishedAt: true, mediaId: true, mediaType: true, updatedAt: true } });
    if (!existing) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    if (body.baseUpdatedAt && new Date(body.baseUpdatedAt).getTime() < existing.updatedAt.getTime() - 1000 && !body.force) {
        return NextResponse.json({ error: 'This post was changed elsewhere since you opened it. Reload to see the latest, or save anyway.', conflict: true }, { status: 409 });
    }
    try {
        const d = await postData(body, existing);
        const post = await prisma.blogPost.update({ where: { id }, data: d, select: { id: true, slug: true, status: true, title: true, publishedAt: true, updatedAt: true, readingTime: true } });
        if (!body.autosave) {
            const action = d.status && d.status !== existing.status ? (d.status === 'published' ? 'post.publish' : 'post.unpublish') : 'post.update';
            await audit(session, action, { type: 'post', id }, `${{ 'post.publish': 'Published', 'post.unpublish': 'Unpublished', 'post.update': 'Edited' }[action]} “${post.title}”`);
        }
        return NextResponse.json(post);
    } catch (e) {
        return NextResponse.json({ error: (e as Error).message }, { status: 400 });
    }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const post = await prisma.blogPost.delete({ where: { id } }).catch(() => null);
    if (!post) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    await audit(session, 'post.delete', { type: 'post', id }, `Deleted “${post.title}”`);
    return NextResponse.json({ ok: true });
}
