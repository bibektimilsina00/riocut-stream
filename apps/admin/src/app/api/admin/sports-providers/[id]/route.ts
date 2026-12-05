import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { parseSportsProvider } from '@/lib/sports-providers';

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const r = parseSportsProvider(await req.json().catch(() => ({})), true);
    if (r.error) return NextResponse.json({ error: r.error }, { status: 400 });
    try {
        const p = await prisma.sportsProviderConfig.update({ where: { id }, data: r.data! });
        const what = Object.keys(r.data!).length === 1 && 'isEnabled' in r.data! ? (p.isEnabled ? 'Enabled' : 'Disabled') : 'Edited';
        await audit(session, `sports.provider.${what.toLowerCase()}`, { type: 'sportsProvider', id }, `${what} sports provider ${p.name}`);
        return NextResponse.json({ provider: p });
    } catch (e) {
        const code = (e as { code?: string }).code;
        if (code === 'P2002') return NextResponse.json({ error: 'A provider with that name already exists' }, { status: 409 });
        if (code === 'P2025') return NextResponse.json({ error: 'Not found' }, { status: 404 });
        throw e;
    }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const { id } = await params;
    const p = await prisma.sportsProviderConfig.delete({ where: { id } }).catch(() => null);
    if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await audit(session, 'sports.provider.delete', { type: 'sportsProvider', id }, `Deleted sports provider ${p.name}`);
    return NextResponse.json({ ok: true });
}
