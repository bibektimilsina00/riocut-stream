import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { checkSportsProvider } from '@/lib/health';

/** Ping a cheap known endpoint for the provider's kind and record speed + status. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const r = await checkSportsProvider((await params).id).catch(() => null);
    if (!r) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (r.probe.err?.startsWith('Only public') || r.probe.err === 'No address configured') return NextResponse.json({ error: r.probe.err }, { status: 400 });
    return NextResponse.json({ status: r.probe.status, provider: { ...r.provider, apiKey: null, hasApiKey: !!r.provider.apiKey }, probe: r.probe });
}
