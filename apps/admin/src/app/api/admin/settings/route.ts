import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { SETTINGS, getSettings, saveSettings } from '@/lib/settings';

export async function GET() {
    const { error } = await requireAdminAuth();
    if (error) return error;
    return NextResponse.json({ values: await getSettings(), schema: SETTINGS });
}

export async function PATCH(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
    const r = await saveSettings(body, session.user.id);
    if (r.error) return NextResponse.json({ error: r.error }, { status: 400 });
    if (r.changed.length) await audit(session, 'settings.update', { type: 'setting' }, `Changed ${r.changed.join(', ')}`);
    return NextResponse.json({ values: await getSettings() });
}
