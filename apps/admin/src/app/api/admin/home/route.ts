import { NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { getInbox } from '@/lib/inbox';

export const dynamic = 'force-dynamic';

/** Home: what analytics doesn't cover. Servers, community, what needs attention, recent admin actions. */
export async function GET() {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const week = new Date(Date.now() - 7 * 864e5);
    const [users, usersToday, usersWeek, signups, rooms, pendingMatch, pendingBlog, reported, takedowns, video, sports, inbox, audit] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { createdAt: { gte: today } } }),
        prisma.user.count({ where: { createdAt: { gte: week } } }),
        prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, name: true, email: true, createdAt: true } }),
        prisma.watchRoom.count({ where: { isActive: true } }),
        prisma.matchComment.count({ where: { status: 'pending' } }),
        prisma.blogComment.count({ where: { status: 'pending' } }),
        prisma.commentReport.groupBy({ by: ['type', 'commentId'] }).then((g) => g.length),
        prisma.takedown.count(),
        prisma.videoProvider.findMany({ where: { isEnabled: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true, lastStatus: true, isDefault: true } }),
        prisma.sportsProviderConfig.findMany({ where: { isEnabled: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true, lastStatus: true } }),
        getInbox(),
        prisma.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, summary: true, actorEmail: true, createdAt: true } }),
    ]);
    return NextResponse.json({
        me: session.user.name || session.user.email?.split('@')[0] || '',
        users, usersToday, usersWeek, signups, rooms,
        comments: { pending: pendingMatch + pendingBlog, reported },
        takedowns,
        servers: { video, sports },
        inbox: inbox.slice(0, 6), inboxTotal: inbox.length,
        audit,
    });
}
