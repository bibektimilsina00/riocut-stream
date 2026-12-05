import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { ROLES } from '@/lib/roles';

type Ctx = { params: Promise<{ id: string }> };

/** Everything the user drawer shows: profile, counts, recent activity. */
export async function GET(_req: NextRequest, { params }: Ctx) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;

    const user = await prisma.user.findUnique({
        where: { id },
        select: {
            id: true, name: true, email: true, role: true, isActive: true, isBanned: true, createdAt: true, updatedAt: true,
            _count: { select: { watchlist: true, continueWatching: true, watchRooms: true, blogComments: true, matchComments: true, tvFavorites: true } },
        },
    });
    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const since = new Date(Date.now() - 30 * 864e5);
    const [watching, watchlist, matchComments, blogComments, rooms, events, sessions, history] = await Promise.all([
        prisma.continueWatching.findMany({ where: { userId: id }, orderBy: { updatedAt: 'desc' }, take: 8, select: { mediaId: true, mediaType: true, title: true, posterPath: true, progress: true, season: true, episode: true, updatedAt: true } }),
        prisma.watchlistItem.findMany({ where: { userId: id }, orderBy: { addedAt: 'desc' }, take: 8, select: { mediaId: true, mediaType: true, title: true, posterPath: true, addedAt: true } }),
        prisma.matchComment.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, content: true, matchKey: true, createdAt: true } }),
        prisma.blogComment.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, content: true, createdAt: true, post: { select: { title: true, slug: true } } } }),
        prisma.watchRoom.findMany({ where: { creatorId: id }, orderBy: { createdAt: 'desc' }, take: 5, select: { id: true, roomCode: true, mediaTitle: true, isActive: true, createdAt: true } }),
        prisma.analyticsEvent.findMany({ where: { userId: id, type: 'pageview' }, orderBy: { createdAt: 'desc' }, take: 15, select: { app: true, path: true, title: true, createdAt: true, country: true, device: true } }),
        prisma.analyticsEvent.groupBy({ by: ['sessionId'], where: { userId: id, createdAt: { gte: since } } }).then((r) => r.length),
        prisma.adminAuditLog.findMany({ where: { targetType: 'user', targetId: id }, orderBy: { createdAt: 'desc' }, take: 10, select: { action: true, summary: true, actorEmail: true, createdAt: true } }),
    ]);

    return NextResponse.json({ user, watching, watchlist, matchComments, blogComments, rooms, events, sessions30d: sessions, history, lastSeenAt: events[0]?.createdAt ?? null, lastCountry: events[0]?.country ?? null, lastDevice: events[0]?.device ?? null });
}

/** PATCH { role?, isBanned?, isActive?, name?, password? } */
export async function PATCH(req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const self = id === session.user.id;

    const target = await prisma.user.findUnique({ where: { id }, select: { email: true, role: true } });
    if (!target) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const data: Prisma.UserUpdateInput = {};
    const changes: string[] = [];

    if (body.role !== undefined) {
        if (!(ROLES as readonly string[]).includes(body.role)) return NextResponse.json({ error: 'Unknown role' }, { status: 400 });
        if (self && body.role !== 'admin') return NextResponse.json({ error: 'You can’t remove your own admin role' }, { status: 400 });
        if (target.role === 'admin' && body.role !== 'admin' && (await prisma.user.count({ where: { role: 'admin', isBanned: false } })) <= 1) {
            return NextResponse.json({ error: 'This is the last admin; make someone else admin first' }, { status: 400 });
        }
        if (body.role !== target.role) { data.role = body.role; changes.push(`role ${target.role} → ${body.role}`); }
    }
    if (body.isBanned !== undefined) {
        if (typeof body.isBanned !== 'boolean') return NextResponse.json({ error: 'isBanned must be true or false' }, { status: 400 });
        if (self && body.isBanned) return NextResponse.json({ error: 'You can’t ban yourself' }, { status: 400 });
        data.isBanned = body.isBanned; changes.push(body.isBanned ? 'banned' : 'unbanned');
    }
    if (body.isActive !== undefined) {
        if (typeof body.isActive !== 'boolean') return NextResponse.json({ error: 'isActive must be true or false' }, { status: 400 });
        if (self && !body.isActive) return NextResponse.json({ error: 'You can’t deactivate yourself' }, { status: 400 });
        data.isActive = body.isActive; changes.push(body.isActive ? 'activated' : 'deactivated');
    }
    if (body.name !== undefined) {
        const name = String(body.name).trim().slice(0, 80);
        if (!name) return NextResponse.json({ error: 'Name can’t be empty' }, { status: 400 });
        data.name = name; changes.push('renamed');
    }
    if (body.password !== undefined) {
        if (String(body.password).length < 8) return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 });
        data.password = await bcrypt.hash(String(body.password), 10); changes.push('password reset');
    }
    if (!changes.length) return NextResponse.json({ error: 'Nothing to change' }, { status: 400 });

    const user = await prisma.user.update({ where: { id }, data, select: { id: true, name: true, email: true, role: true, isBanned: true, isActive: true, createdAt: true } });
    const action = body.isBanned === true ? 'user.ban' : body.isBanned === false ? 'user.unban' : data.role ? 'user.role' : 'user.update';
    await audit(session, action, { type: 'user', id }, `${target.email}: ${changes.join(', ')}`);
    return NextResponse.json(user);
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    if (id === session.user.id) return NextResponse.json({ error: 'You can’t delete your own account here' }, { status: 400 });

    const target = await prisma.user.findUnique({ where: { id }, select: { email: true, role: true } });
    if (!target) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    if (target.role === 'admin' && (await prisma.user.count({ where: { role: 'admin' } })) <= 1) {
        return NextResponse.json({ error: 'Can’t delete the last admin' }, { status: 400 });
    }
    await prisma.user.delete({ where: { id } });
    await audit(session, 'user.delete', { type: 'user', id }, `Deleted ${target.email} and all their data`);
    return NextResponse.json({ ok: true });
}
