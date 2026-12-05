import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { parseVideoProvider } from '@/lib/video-providers';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const r = parseVideoProvider(await req.json().catch(() => ({})), true);
    if (r.error) return NextResponse.json({ error: r.error }, { status: 400 });
    if (r.data!.isEnabled === false && (await prisma.videoProvider.findUnique({ where: { id }, select: { isDefault: true } }))?.isDefault)
        return NextResponse.json({ error: 'Make another server the default before disabling this one' }, { status: 400 });
    if (r.data!.isDefault) r.data!.isEnabled = true;
    try {
        const p = await prisma.$transaction(async (tx) => {
            if (r.data!.isDefault) await tx.videoProvider.updateMany({ where: { id: { not: id } }, data: { isDefault: false } });
            return tx.videoProvider.update({ where: { id }, data: r.data! });
        });
        const keys = Object.keys(r.data!);
        const what = keys.length === 1 && keys[0] === 'isEnabled' ? (p.isEnabled ? 'Enabled' : 'Disabled') : r.data!.isDefault && keys.length <= 2 ? 'Set as default' : 'Edited';
        await audit(session, 'video.provider.update', { type: 'videoProvider', id }, `${what} movie server ${p.name}`);
        return NextResponse.json({ provider: p });
    } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === 'P2002') return NextResponse.json({ error: 'A server with that name or slug already exists' }, { status: 409 });
        if (code === 'P2025') return NextResponse.json({ error: 'Not found' }, { status: 404 });
        throw e;
    }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const p = await prisma.videoProvider.delete({ where: { id } }).catch(() => null);
    if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await audit(session, 'video.provider.delete', { type: 'videoProvider', id }, `Deleted movie server ${p.name}`);
    return NextResponse.json({ ok: true });
}
