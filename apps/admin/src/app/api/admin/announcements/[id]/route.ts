import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { parseAnnouncement } from '@/lib/announcement-input';

type Ctx = { params: Promise<{ id: string }> };

/** PATCH { isActive } to pause/resume, or the full form to edit. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const keys = Object.keys(body);
    if (keys.length === 1 && typeof body.isActive === 'boolean') {
        const item = await prisma.systemNotification.update({ where: { id }, data: { isActive: body.isActive } });
        await audit(session, body.isActive ? 'announcement.enable' : 'announcement.disable', { type: 'announcement', id }, `${body.isActive ? 'Resumed' : 'Stopped'} “${item.title}”`);
        return NextResponse.json(item);
    }
    const r = parseAnnouncement(body);
    if (r.error) return NextResponse.json({ error: r.error }, { status: 400 });
    const item = await prisma.systemNotification.update({ where: { id }, data: r.data! });
    await audit(session, 'announcement.update', { type: 'announcement', id }, `Edited “${item.title}”`);
    return NextResponse.json(item);
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const item = await prisma.systemNotification.delete({ where: { id } }).catch(() => null);
    if (!item) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await audit(session, 'announcement.delete', { type: 'announcement', id }, `Deleted “${item.title}”`);
    return NextResponse.json({ ok: true });
}
