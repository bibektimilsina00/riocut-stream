// Server-only TMDB access. Calls TMDB directly (the browser goes through /api/tmdb, which holds the key)
// and lets Next cache each response for an hour, so a title costs one TMDB call per hour however many
// visitors, metadata, JSON-LD and page renders ask for it.
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { dehydrate, QueryClient } from '@tanstack/react-query';
import { getActiveTmdbKey } from '@riocut/services';
import { blockedKeys, stripBlocked } from '@riocut/services/takedown';
import { detailKey, detailParams } from '@/components/home/tmdb';

const TMDB = 'https://api.themoviedb.org/3';
// `next build` has no database; use the key from the build environment there.
const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';

export class TmdbError extends Error {
    constructor(public status: number, path: string) {
        super(`TMDB ${path} ${status}`);
    }
}

export async function tmdbServer<T>(path: string, params: Record<string, string | number> = {}, revalidate = 3600): Promise<T> {
    if (typeof window !== 'undefined') throw new Error('tmdbServer is server-only');
    const key = (BUILDING ? null : await getActiveTmdbKey()) ?? process.env.TMDB_API_KEY ?? process.env.NEXT_PUBLIC_TMDB_API_KEY;
    if (!key) throw new TmdbError(503, path);
    const url = new URL(`${TMDB}/${path}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    url.searchParams.set('api_key', key);
    const res = await fetch(url, { next: { revalidate }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new TmdbError(res.status, path);
    const json = (await res.json()) as T;
    return BUILDING ? json : stripBlocked(path, json, await blockedKeys()); // hide taken-down titles from lists
}

/**
 * Full details for a title (same request as DetailPage), shared by metadata, JSON-LD and the page.
 * Unknown ids become a real 404. It must be called from the layout: once the page's loading.tsx starts
 * streaming, the 200 status is already sent. Other failures return null and the browser fetches as before.
 */
export const getDetail = cache(async <T = Record<string, unknown>>(type: 'movie' | 'tv', id: number): Promise<T | null> => {
    if (!Number.isInteger(id) || id <= 0) notFound();
    try {
        return await tmdbServer<T>(`${type}/${id}`, detailParams(type));
    } catch (e) {
        if (e instanceof TmdbError && e.status === 404) notFound();
        return null;
    }
});

/** Dehydrated React Query state for a detail page (empty if TMDB failed; the browser then fetches). */
export async function detailState(type: 'movie' | 'tv', id: number) {
    const qc = new QueryClient();
    const data = await getDetail(type, id);
    if (data) qc.setQueryData(detailKey(type, id), data);
    return dehydrate(qc);
}

/** Prefetch a list query for a page's first paint; failures just leave it to the browser. */
export async function listState<R>(key: readonly unknown[], path: string, pick: (r: never) => R, revalidate = 600) {
    const qc = new QueryClient();
    await qc.prefetchQuery({ queryKey: key, queryFn: async () => pick((await tmdbServer(path, {}, revalidate)) as never) });
    return dehydrate(qc);
}
