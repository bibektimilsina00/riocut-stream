import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';

const SORTS = { newest: { createdAt: 'desc' }, oldest: { createdAt: 'asc' }, name: { name: 'asc' } } as const;

/** Tabs on the Users page. Accounts are only created by people signing up on the sites. */
const TABS = ['all', 'members', 'admins', 'new', 'banned'] as const;
type Tab = (typeof TABS)[number];
function tabWhere(t: Tab): Prisma.UserWhereInput {
    switch (t) {
        case 'members': return { role: 'user', isBanned: false };
        case 'admins': return { role: 'admin' };
        case 'new': return { createdAt: { gte: new Date(Date.now() - 7 * 864e5) } };
        case 'banned': return { isBanned: true };
        default: return {};
    }
}

/** GET /api/admin/users?tab=all|members|admins|new|banned&search=&sort=&page=&limit= */
export async function GET(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;

    const q = req.nextUrl.searchParams;
    const search = (q.get('search') ?? '').trim().slice(0, 100);
    const tab: Tab = (TABS as readonly string[]).includes(q.get('tab') ?? '') ? (q.get('tab') as Tab) : 'all';
    const sort = (q.get('sort') ?? 'newest') as keyof typeof SORTS;
    const limit = Math.min(100, Math.max(1, Number(q.get('limit')) || 25));
    const page = Math.max(1, Number(q.get('page')) || 1);
    const find: Prisma.UserWhereInput = search ? { OR: [{ name: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }] } : {};
    const where: Prisma.UserWhereInput = { AND: [find, tabWhere(tab)] };

    const [users, total, ...counts] = await Promise.all([
        prisma.user.findMany({
            where,
            select: { id: true, name: true, email: true, role: true, isActive: true, isBanned: true, createdAt: true },
            orderBy: SORTS[sort] ?? SORTS.newest,
            skip: (page - 1) * limit,
            take: limit,
        }),
        prisma.user.count({ where }),
        // tab counts follow the search box, so the tabs show where the matches are
        ...TABS.map((t) => prisma.user.count({ where: { AND: [find, tabWhere(t)] } })),
    ]);

    // Last seen = newest analytics event per user on this page (one grouped query).
    const seen = users.length
        ? await prisma.analyticsEvent.groupBy({ by: ['userId'], where: { userId: { in: users.map((u) => u.id) } }, _max: { createdAt: true } })
        : [];
    const lastSeen = new Map(seen.map((s) => [s.userId, s._max.createdAt]));

    return NextResponse.json({
        users: users.map((u) => ({ ...u, lastSeenAt: lastSeen.get(u.id) ?? null })),
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
        counts: Object.fromEntries(TABS.map((t, i) => [t, counts[i]])),
        me: session.user.id,
    });
}
