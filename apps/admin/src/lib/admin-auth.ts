import { NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { auth } from '@/lib/auth';

export type AdminSession = { user: { id: string; email: string; name: string; role: string } };

/**
 * Guard for every admin API route. Checks the role in the database on each call, not the copy in
 * the login token, so a demoted or banned admin loses access immediately.
 */
export async function requireAdminAuth(): Promise<
    { error: NextResponse; session: null } | { error: null; session: AdminSession }
> {
    const session = await auth();
    const id = (session?.user as { id?: string } | undefined)?.id;
    if (!id) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }), session: null };

    const user = await prisma.user.findUnique({
        where: { id },
        select: { id: true, email: true, name: true, role: true, isBanned: true, isActive: true },
    });
    if (!user || user.role !== 'admin' || user.isBanned || !user.isActive) {
        return { error: NextResponse.json({ error: 'Forbidden: Admin access required' }, { status: 403 }), session: null };
    }
    return { error: null, session: { user: { id: user.id, email: user.email, name: user.name, role: user.role } } };
}
