import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { parseTakedown } from '@/lib/takedown-input';

export async function GET() {
    const { error } = await requireAdminAuth();
    if (error) return error;
    return NextResponse.json({ takedowns: await prisma.takedown.findMany({ orderBy: { createdAt: 'desc' } }) });
}

/** POST { kind, ref, title, reason, note? } — the sites stop serving it within 30 seconds. */
export async function POST(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const r = parseTakedown(await req.json().catch(() => ({})));
    if (!r.data) return NextResponse.json({ error: r.error }, { status: 400 });
    try {
        const t = await prisma.takedown.create({ data: { ...r.data, createdBy: session.user.email } });
        await audit(session, 'takedown.create', { type: 'takedown', id: t.id }, `Took down ${t.kind} “${t.title}” (${t.reason})`);
        return NextResponse.json({ takedown: t }, { status: 201 });
    } catch (e) {
        if ((e as { code?: string }).code === 'P2002') return NextResponse.json({ error: 'That is already taken down' }, { status: 409 });
        throw e;
    }
}
