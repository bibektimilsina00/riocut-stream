import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';

/** GET ?status=live|closed|all&search=&page= */
export async function GET(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const q = req.nextUrl.searchParams;
    const status = q.get('status') ?? 'live';
    const search = (q.get('search') ?? '').trim().slice(0, 100);
    const page = Math.max(1, Number(q.get('page')) || 1);
    const where: Prisma.WatchRoomWhereInput = {
        ...(status === 'live' && { isActive: true }),
        ...(status === 'closed' && { isActive: false }),
        ...(search && { OR: [{ roomCode: { contains: search, mode: 'insensitive' } }, { mediaTitle: { contains: search, mode: 'insensitive' } }, { creator: { email: { contains: search, mode: 'insensitive' } } }] }),
    };
    const [rooms, total, live, today] = await Promise.all([
        prisma.watchRoom.findMany({
            where, orderBy: { lastActiveAt: 'desc' }, skip: (page - 1) * 25, take: 25,
            select: {
                id: true, roomCode: true, mediaTitle: true, mediaType: true, posterPath: true, season: true, episode: true, sport: true,
                isActive: true, createdAt: true, lastActiveAt: true,
                creator: { select: { id: true, name: true, email: true } },
                _count: { select: { messages: true, participants: true } },
                participants: { where: { leftAt: null }, select: { id: true } },
            },
        }),
        prisma.watchRoom.count({ where }),
        prisma.watchRoom.count({ where: { isActive: true } }),
        prisma.watchRoom.count({ where: { createdAt: { gte: new Date(Date.now() - 864e5) } } }),
    ]);
    return NextResponse.json({
        rooms: rooms.map(({ participants, ...r }) => ({ ...r, here: participants.length })),
        total, page, pages: Math.max(1, Math.ceil(total / 25)), live, today,
    });
}
