import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { hideNote } from '@/lib/anomalies';

/** POST { at, text } adds a chart note; DELETE ?id= removes one (automatic audit-log notes are hidden instead). */
export async function POST(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const b = await req.json().catch(() => ({}));
    const at = new Date(b.at);
    const text = typeof b.text === 'string' ? b.text.trim().slice(0, 140) : '';
    if (isNaN(+at) || !text) return NextResponse.json({ error: 'Pick a date and write a note' }, { status: 400 });
    const note = await prisma.annotation.create({ data: { at, text, createdBy: session.user.email } });
    return NextResponse.json({ note }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const id = req.nextUrl.searchParams.get('id') ?? '';
    // "log:<id>" = an automatic note from the audit log: hide it from the charts only.
    if (id.startsWith('log:')) await hideNote(id.slice(4));
    else await prisma.annotation.deleteMany({ where: { id } });
    return NextResponse.json({ ok: true });
}
