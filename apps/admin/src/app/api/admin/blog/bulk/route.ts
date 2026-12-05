import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';

/** POST { ids, action: 'publish' | 'unpublish' | 'delete' } */
export async function POST(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { ids, action } = await req.json().catch(() => ({}));
    if (!Array.isArray(ids) || !ids.length || ids.length > 200) return NextResponse.json({ error: 'Select 1–200 posts' }, { status: 400 });
    const where = { id: { in: ids.map(String) } };
    let n = 0;
    if (action === 'delete') n = (await prisma.blogPost.deleteMany({ where })).count;
    else if (action === 'unpublish') n = (await prisma.blogPost.updateMany({ where, data: { status: 'draft' } })).count;
    else if (action === 'publish') {
        // Posts published for the first time get today’s date; others keep theirs.
        await prisma.blogPost.updateMany({ where: { ...where, publishedAt: null }, data: { publishedAt: new Date() } });
        n = (await prisma.blogPost.updateMany({ where, data: { status: 'published' } })).count;
    } else return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    await audit(session, `post.bulk.${action}`, { type: 'post' }, `${action[0].toUpperCase()}${action.slice(1)}ed ${n} posts`.replace('Deleteed', 'Deleted'));
    return NextResponse.json({ count: n });
}
