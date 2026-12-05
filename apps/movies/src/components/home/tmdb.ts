import type { MediaItem } from '@/lib/api/tmdb';

/** GET through the app's `/api/tmdb` proxy (it holds the API key). */
export async function tmdb<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
    const res = await fetch(`/api/tmdb/${path}?${qs}`);
    if (!res.ok) throw new Error(`TMDB ${path} ${res.status}`);
    return res.json();
}

// Shared by the client queries and the server prefetch (lib/tmdb-server.ts): the query keys, params and
// shapes must match exactly, or the server-rendered data wouldn't be picked up by React Query.
export const detailKey = (type: 'movie' | 'tv', id: number) => ['detail', type, id] as const;
export const detailParams = (type: 'movie' | 'tv') => ({
    append_to_response: `credits,videos,recommendations,similar,images,${type === 'movie' ? 'release_dates' : 'content_ratings'}`,
    include_image_language: 'en,null',
});
export const catalogHeroPath = (type: 'movie' | 'tv') => `trending/${type}/day`;
export const pickHero = (r: { results: MediaItem[] }) => r.results.filter((m) => m.backdrop_path && m.overview).slice(0, 8);

export const mediaType = (m: MediaItem): 'movie' | 'tv' => m.media_type ?? ('title' in m ? 'movie' : 'tv');
export const titleOf = (m: MediaItem) => ('title' in m ? m.title : m.name);
export const yearOf = (m: MediaItem) => ('release_date' in m ? m.release_date : m.first_air_date)?.slice(0, 4) ?? '';

// ponytail: TMDB genre ids never change, so a static map beats two /genre/list requests.
const GENRES: Record<number, string> = {
    28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary',
    18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
    9648: 'Mystery', 10749: 'Romance', 878: 'Science Fiction', 10770: 'TV Movie', 53: 'Thriller',
    10752: 'War', 37: 'Western', 10759: 'Action & Adventure', 10762: 'Kids', 10763: 'News',
    10764: 'Reality', 10765: 'Sci-Fi & Fantasy', 10766: 'Soap', 10767: 'Talk', 10768: 'War & Politics',
};
export const genreName = (id?: number) => (id ? GENRES[id] : undefined);

/** Movie genres for filters, A–Z. */
export const MOVIE_GENRES = [28, 12, 16, 35, 80, 99, 18, 10751, 14, 36, 27, 10402, 9648, 10749, 878, 53, 10752, 37]
    .map((id) => ({ id, name: GENRES[id] }))
    .sort((a, b) => a.name.localeCompare(b.name));

/** TV genres for filters, A–Z. */
export const TV_GENRES = [10759, 16, 35, 80, 99, 18, 10751, 10762, 9648, 10764, 10765, 10766, 10768, 37]
    .map((id) => ({ id, name: GENRES[id] }))
    .sort((a, b) => a.name.localeCompare(b.name));
