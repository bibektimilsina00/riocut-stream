import { redirect } from 'next/navigation';
import { prisma } from '@riocut/db';
import { auth } from '@/lib/auth';

/** Server-side guard for admin pages: checks the role in the database, not the login token. */
export async function requireAdminPage(next = '/admin/dashboard') {
    const session = await auth();
    const id = (session?.user as { id?: string } | undefined)?.id;
    if (!id) redirect(`/login?callbackUrl=${encodeURIComponent(next)}`);
    const user = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, isBanned: true, isActive: true } });
    if (!user || user.role !== 'admin' || user.isBanned || !user.isActive) redirect('/login?denied=1');
    return { id: user.id, name: user.name, email: user.email };
}
