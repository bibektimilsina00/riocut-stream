import type { Prisma } from '@prisma/client';
import { prisma } from '@riocut/db';
import type { AdminSession } from './admin-auth';

/**
 * Record an admin action in the audit log. Never throws: a logging failure must not undo the
 * action the admin just took.
 *   await audit(session, 'user.ban', { type: 'user', id }, `Banned ${email}`)
 */
export async function audit(
    session: AdminSession,
    action: string,
    target: { type: string; id?: string | null },
    summary: string,
    meta?: Prisma.InputJsonValue,
) {
    try {
        await prisma.adminAuditLog.create({
            data: { actorId: session.user.id, actorEmail: session.user.email, action, targetType: target.type, targetId: target.id ?? null, summary, meta },
        });
    } catch (e) {
        console.error('[audit] write failed', action, e);
    }
}
