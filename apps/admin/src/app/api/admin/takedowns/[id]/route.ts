import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';

/** DELETE — restore: the title is served again within 30 seconds. */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const t = await prisma.takedown.delete({ where: { id: (await params).id } }).catch(() => null);
    if (!t) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await audit(session, 'takedown.restore', { type: 'takedown', id: t.id }, `Restored ${t.kind} “${t.title}”`);
    return NextResponse.json({ ok: true });
}
