import { NextRequest, NextResponse } from 'next/server';
import { getActiveTmdbKey } from '@riocut/services';
import { requireAdminAuth } from '@/lib/admin-auth';

/** GET ?q= — movies and shows, for linking a blog post to a title. */
export async function GET(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 100);
    if (q.length < 2) return NextResponse.json({ results: [] });
    const key = await getActiveTmdbKey();
    if (!key) return NextResponse.json({ error: 'No TMDB key configured (Settings → Integrations)' }, { status: 503 });
    const r = await fetch(`https://api.themoviedb.org/3/search/multi?api_key=${key}&query=${encodeURIComponent(q)}&include_adult=false`, { signal: AbortSignal.timeout(8000), next: { revalidate: 3600 } });
    if (!r.ok) return NextResponse.json({ error: 'TMDB search failed' }, { status: 502 });
    const d = await r.json();
    const results = (d.results ?? [])
        .filter((x: { media_type: string }) => x.media_type === 'movie' || x.media_type === 'tv')
        .slice(0, 8)
        .map((x: { id: number; media_type: string; title?: string; name?: string; poster_path: string | null; release_date?: string; first_air_date?: string }) => ({
            id: x.id, type: x.media_type, title: x.title ?? x.name, poster: x.poster_path, year: (x.release_date ?? x.first_air_date ?? '').slice(0, 4),
        }));
    return NextResponse.json({ results });
}
