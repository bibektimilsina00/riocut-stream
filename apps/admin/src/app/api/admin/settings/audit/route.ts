import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';

/** GET ?search=&type=&page= — newest first, 50 per page. */
export async function GET(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const q = req.nextUrl.searchParams;
    const search = (q.get('search') ?? '').trim().slice(0, 100);
    const type = q.get('type');
    const page = Math.max(1, Number(q.get('page')) || 1);
    const where: Prisma.AdminAuditLogWhereInput = {
        ...(type && { targetType: type }),
        ...(search && { OR: [{ summary: { contains: search, mode: 'insensitive' } }, { actorEmail: { contains: search, mode: 'insensitive' } }, { action: { contains: search, mode: 'insensitive' } }] }),
    };
    const [entries, total, types] = await Promise.all([
        prisma.adminAuditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 50, take: 50 }),
        prisma.adminAuditLog.count({ where }),
        prisma.adminAuditLog.groupBy({ by: ['targetType'], _count: true }),
    ]);
    return NextResponse.json({ entries, total, page, pages: Math.max(1, Math.ceil(total / 50)), types: types.map((t) => t.targetType).sort() });
}
