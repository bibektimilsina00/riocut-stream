import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { checkVideoProvider } from '@/lib/health';

/** Load the server's page for a known movie (Fight Club, TMDB 550) and record speed + status. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const r = await checkVideoProvider((await params).id).catch(() => null);
    if (!r) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (r.probe.err?.startsWith('Only public')) return NextResponse.json({ error: r.probe.err }, { status: 400 });
    return NextResponse.json({ status: r.probe.status, ms: r.probe.ms, httpStatus: r.probe.httpStatus, provider: r.provider });
}
