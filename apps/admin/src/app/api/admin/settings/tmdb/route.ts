import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { clearActiveTmdbKey, getActiveTmdbKeyStatus, setActiveTmdbKey } from '@riocut/services';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';

/** The TMDB key all four sites use (falls back to the TMDB_API_KEY env var when none is stored). */
export async function GET() {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const status = await getActiveTmdbKeyStatus();
    const by = status.updatedBy ? await prisma.user.findUnique({ where: { id: status.updatedBy }, select: { email: true } }) : null;
    return NextResponse.json({ ...status, updatedBy: by?.email ?? null, envFallback: !!process.env.TMDB_API_KEY });
}

export async function PUT(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const body = await req.json().catch(() => ({}));
    const key = typeof body?.tmdbApiKey === 'string' ? body.tmdbApiKey.trim() : '';
    if (!/^[a-f0-9]{32}$/i.test(key)) return NextResponse.json({ error: 'That doesn’t look like a TMDB API key (v3, 32 characters)' }, { status: 400 });

    // Check it works before every site starts using it.
    const test = await fetch(`https://api.themoviedb.org/3/configuration?api_key=${key}`, { signal: AbortSignal.timeout(8000), cache: 'no-store' })
        .then((r) => r.status).catch(() => 0);
    if (test === 401) return NextResponse.json({ error: 'TMDB rejected this key' }, { status: 400 });
    if (test !== 200) return NextResponse.json({ error: 'Couldn’t reach TMDB to check the key; try again' }, { status: 502 });

    await setActiveTmdbKey(key, session.user.id);
    await audit(session, 'integration.tmdb.set', { type: 'setting', id: 'tmdb' }, `Set TMDB key ••••${key.slice(-4)}`);
    return NextResponse.json({ ok: true });
}

export async function DELETE() {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    await clearActiveTmdbKey();
    await audit(session, 'integration.tmdb.clear', { type: 'setting', id: 'tmdb' }, 'Removed stored TMDB key (sites use the server env key)');
    return NextResponse.json({ ok: true });
}
