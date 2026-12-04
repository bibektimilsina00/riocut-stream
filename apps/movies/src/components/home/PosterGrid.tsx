'use client';

import { useEffect, useMemo } from 'react';
import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query';
import { useInfiniteScroll } from '@riocut/ui/hooks/useInfiniteScroll';
import type { MediaItem } from '@/lib/api/tmdb';
import { PosterCard } from './Row';
import { tmdb } from './tmdb';

export type TmdbPage = { page: number; total_pages: number; results: MediaItem[] };
export const gridKey = (type: 'movie' | 'tv', params: Record<string, string | number>, path = `discover/${type}`) => ['poster-grid', type, path, params];
export type GridData = InfiniteData<TmdbPage>;

/** Endless poster grid over a paginated TMDB list (discover by default); the next page loads well before the end. */
export default function PosterGrid({ type, params = {}, path = `discover/${type}`, empty = 'Nothing matches these filters.', onFirstItems }: {
    type: 'movie' | 'tv';
    params?: Record<string, string | number>;
    path?: string;
    empty?: string;
    /** Called once the first page arrives, e.g. to colour the page from the top result. */
    onFirstItems?: (items: MediaItem[]) => void;
}) {
    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } = useInfiniteQuery({
        queryKey: gridKey(type, params, path),
        initialPageParam: 1,
        staleTime: 10 * 60_000,
        queryFn: ({ pageParam }) => tmdb<TmdbPage>(path, { ...params, page: pageParam }),
        // TMDB stops serving discover results after page 500.
        getNextPageParam: (last) => (last.page < Math.min(last.total_pages, 500) ? last.page + 1 : undefined),
    });
    // Pages can overlap when popularity shifts between requests; keep the first copy.
    const items = useMemo(() => {
        const seen = new Set<number>();
        return (data?.pages.flatMap((p) => p.results) ?? []).filter((m) => m.poster_path && !seen.has(m.id) && seen.add(m.id));
    }, [data]);

    const first = data?.pages[0]?.results;
    useEffect(() => { if (first) onFirstItems?.(first); }, [first, onFirstItems]);

    const sentinel = useInfiniteScroll({ onLoadMore: fetchNextPage, hasMore: !!hasNextPage, isLoading: isFetchingNextPage, rootMargin: '1200px' });

    return (
        <>
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {items.map((m) => <PosterCard key={m.id} item={m} type={type} className="w-full" />)}
                {(isLoading || isFetchingNextPage) && Array.from({ length: 12 }, (_, i) => (
                    <div key={`s${i}`} className="aspect-[2/3] shimmer rounded-2xl" />
                ))}
            </div>
            {!isLoading && !items.length && <p className="py-20 text-center text-white/60">{empty}</p>}
            <div ref={sentinel} className="h-px" />
        </>
    );
}
