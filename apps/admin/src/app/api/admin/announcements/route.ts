import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { parseAnnouncement } from '@/lib/announcement-input';

export async function GET() {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const items = await prisma.systemNotification.findMany({
        orderBy: { createdAt: 'desc' }, take: 100,
        include: { creator: { select: { name: true, email: true } } },
    });
    return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const r = parseAnnouncement(await req.json().catch(() => ({})));
    if (r.error) return NextResponse.json({ error: r.error }, { status: 400 });
    const item = await prisma.systemNotification.create({ data: { ...r.data!, creatorId: session.user.id, isActive: true } });
    await audit(session, 'announcement.create', { type: 'announcement', id: item.id }, `Published “${item.title}”`);
    return NextResponse.json(item, { status: 201 });
}
