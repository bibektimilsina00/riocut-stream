import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';

type Ctx = { params: Promise<{ id: string }> };

/** Room detail: participants and the latest 200 chat messages. */
export async function GET(_req: NextRequest, { params }: Ctx) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const room = await prisma.watchRoom.findUnique({
        where: { id },
        include: {
            creator: { select: { id: true, name: true, email: true } },
            participants: { orderBy: { joinedAt: 'desc' }, take: 100 },
            messages: { orderBy: { createdAt: 'desc' }, take: 200 },
        },
    });
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    return NextResponse.json({ ...room, messages: room.messages.reverse() });
}

/** PATCH { isActive: false } closes the room (people inside are disconnected within 30 s). */
export async function PATCH(req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const { isActive } = await req.json().catch(() => ({}));
    if (typeof isActive !== 'boolean') return NextResponse.json({ error: 'isActive must be true or false' }, { status: 400 });
    const room = await prisma.watchRoom.update({ where: { id }, data: { isActive } }).catch(() => null);
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    if (!isActive) await prisma.roomParticipant.updateMany({ where: { roomId: id, leftAt: null }, data: { leftAt: new Date() } });
    await audit(session, isActive ? 'room.reopen' : 'room.close', { type: 'room', id }, `${isActive ? 'Reopened' : 'Closed'} room ${room.roomCode} (${room.mediaTitle})`);
    return NextResponse.json({ ok: true });
}

/** DELETE ?message=<id> removes one chat message; without it deletes the room and its history. */
export async function DELETE(req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const messageId = req.nextUrl.searchParams.get('message');
    if (messageId) {
        const m = await prisma.chatMessage.deleteMany({ where: { id: messageId, roomId: id } });
        if (!m.count) return NextResponse.json({ error: 'Message not found' }, { status: 404 });
        await audit(session, 'room.message.delete', { type: 'room', id }, 'Deleted a chat message');
        return NextResponse.json({ ok: true });
    }
    const room = await prisma.watchRoom.delete({ where: { id } }).catch(() => null);
    if (!room) return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    await audit(session, 'room.delete', { type: 'room', id }, `Deleted room ${room.roomCode} (${room.mediaTitle})`);
    return NextResponse.json({ ok: true });
}
