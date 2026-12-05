import { NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { runAndRecordCleanup } from '@/lib/cleanup';

/** "Run cleanup now" on System status. */
export async function POST() {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const result = await runAndRecordCleanup(session.user.email);
    const removed = Object.entries(result).filter(([k, v]) => k !== 'ms' && v > 0).map(([k, v]) => `${v} ${k}`).join(', ') || 'nothing';
    await audit(session, 'system.cleanup', { type: 'system' }, `Ran cleanup: ${removed}`);
    return NextResponse.json(result);
}
