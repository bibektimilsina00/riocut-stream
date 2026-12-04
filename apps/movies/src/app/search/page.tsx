'use client';

import { trackEvent } from '@riocut/analytics/tracker';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Search as SearchIcon, X } from 'lucide-react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { searchMulti } from '@/lib/tmdb';
import type { SearchResult, MediaItem, TMDbResponse } from '@/lib/api/tmdb';
import Footer from '@/components/Footer';
import { AmbientShell, BackToTop } from '@/components/home/Ambient';
import { useDominantColor } from '@/components/home/Hero';
import { PosterCard } from '@/components/home/Row';
import { tmdb } from '@/components/home/tmdb';
import { useInfiniteScroll } from '@riocut/ui/hooks/useInfiniteScroll';

type MediaSearchResult = SearchResult & { media_type: 'movie' | 'tv' };

const RECENT_KEY = 'riocut_recent_searches';
const MAX_RECENT = 8;
const GRID = 'grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6';

function readRecent(): string[] {
    try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]'); } catch { return []; }
}

function Skeletons({ n = 12 }: { n?: number }) {
    return <>{Array.from({ length: n }, (_, i) => <div key={i} className="shimmer aspect-[2/3] rounded-2xl" />)}</>;
}

function SearchContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const urlQuery = searchParams?.get('q') ?? '';

    const [input, setInput] = useState(urlQuery);
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [recent, setRecent] = useState<string[]>([]);
    useEffect(() => setRecent(readRecent()), []);

    // Debounce input → effective query (300ms)
    const [activeQuery, setActiveQuery] = useState(urlQuery);
    useEffect(() => {
        const t = window.setTimeout(() => setActiveQuery(input.trim()), 300);
        return () => window.clearTimeout(t);
    }, [input]);

    // Sync URL with debounced query
    useEffect(() => {
        const current = searchParams?.get('q') ?? '';
        if (activeQuery === current) return;
        const sp = new URLSearchParams(searchParams?.toString() ?? '');
        if (activeQuery) sp.set('q', activeQuery);
        else sp.delete('q');
        const qs = sp.toString();
        router.replace(qs ? `/search?${qs}` : '/search', { scroll: false });
    }, [activeQuery, router, searchParams]);

    const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } = useInfiniteQuery<TMDbResponse<SearchResult>>({
        queryKey: ['searchMulti', activeQuery],
        enabled: activeQuery.length > 0,
        initialPageParam: 1,
        queryFn: ({ pageParam }) => searchMulti(activeQuery, pageParam as number),
        getNextPageParam: (last) => (last.page < last.total_pages ? last.page + 1 : undefined),
        staleTime: 60_000,
    });

    const results = useMemo<MediaSearchResult[]>(() => {
        const out: MediaSearchResult[] = [];
        const seen = new Set<string>();
        for (const page of data?.pages ?? []) {
            for (const r of page.results) {
                if ((r.media_type !== 'movie' && r.media_type !== 'tv') || !r.poster_path) continue;
                const key = `${r.media_type}:${r.id}`;
                if (seen.has(key)) continue;
                seen.add(key);
                out.push(r as MediaSearchResult);
            }
        }
        return out;
    }, [data]);

    // Remember a query once the user has stopped typing for a moment.
    useEffect(() => {
        if (activeQuery.length < 2) return;
        const t = window.setTimeout(() => {
            const next = [activeQuery, ...readRecent().filter((q) => q.toLowerCase() !== activeQuery.toLowerCase())].slice(0, MAX_RECENT);
            localStorage.setItem(RECENT_KEY, JSON.stringify(next));
            setRecent(next);
        }, 1200);
        return () => window.clearTimeout(t);
    }, [activeQuery]);
    // One search event per settled query, with how many results it found (0 = content gap).
    const total = data?.pages[0]?.total_results;
    useEffect(() => {
        if (activeQuery.length < 2 || isLoading || total === undefined) return;
        const t = window.setTimeout(() => trackEvent('search', { q: activeQuery.toLowerCase(), results: total }), 1500);
        return () => window.clearTimeout(t);
    }, [activeQuery, isLoading, total]);
    const removeRecent = (q: string) => {
        const next = recent.filter((r) => r !== q);
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
        setRecent(next);
    };

    const { data: trending = [], isLoading: trendingLoading } = useQuery({
        queryKey: ['search-trending'],
        staleTime: 10 * 60_000,
        queryFn: () => tmdb<{ results: MediaItem[] }>('trending/all/day').then((r) =>
            r.results.filter((m) => m.poster_path && (m.media_type === 'movie' || m.media_type === 'tv')).slice(0, 18)),
    });

    // Tint the page from the top result (or today's top trending title).
    const color = useDominantColor((activeQuery ? results[0] : trending[0])?.backdrop_path ?? null);

    const sentinelRef = useInfiniteScroll({
        onLoadMore: () => fetchNextPage(),
        hasMore: !!hasNextPage,
        isLoading: isFetchingNextPage,
        rootMargin: '1000px',
    });

    const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' && results[0]) {
            e.preventDefault();
            router.push(`/${results[0].media_type}/${results[0].id}`);
        } else if (e.key === 'Escape') {
            inputRef.current?.blur();
        }
    };

    const clearInput = () => {
        setInput('');
        setActiveQuery('');
        inputRef.current?.focus();
    };

    // Typing ahead of the debounce, or the first page in flight: show the shimmer, not stale results.
    const searching = input.trim() !== activeQuery || (activeQuery.length > 0 && isLoading);
    const showResults = input.trim().length > 0;

    return (
        <AmbientShell color={color}>
            <main className="relative z-10 px-6 pb-10 pt-10 md:px-14 md:pt-16">
                <div className="mx-auto max-w-3xl text-center">
                    <h1 className="text-4xl font-bold tracking-tight md:text-5xl">Ready for an adventure?</h1>

                    <div className="group/search relative mt-8">
                        <SearchIcon className="pointer-events-none absolute left-6 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-white/50 transition group-focus-within/search:text-white" />
                        <input
                            ref={inputRef}
                            type="search"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={onKeyDown}
                            placeholder="Search movies and shows…"
                            autoFocus
                            autoComplete="off"
                            spellCheck={false}
                            aria-label="Search movies and shows"
                            className="h-16 w-full rounded-full border border-white/15 bg-white/[0.07] pl-14 pr-14 text-lg text-white shadow-2xl shadow-black/30 outline-none backdrop-blur-xl transition placeholder:text-white/40 focus:border-white/35 focus:bg-white/[0.1] [&::-webkit-search-cancel-button]:hidden"
                        />
                        {input && (
                            <button onClick={clearInput} aria-label="Clear search" className="absolute right-4 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white">
                                <X className="h-5 w-5" />
                            </button>
                        )}
                        {/* thin shimmer line under the box while searching */}
                        {searching && showResults && <span aria-hidden className="shimmer absolute inset-x-10 -bottom-3 h-0.5 rounded-full" />}
                    </div>

                    {recent.length > 0 && (
                        <div className="mt-7 flex flex-wrap justify-center gap-2.5">
                            {recent.map((q) => (
                                <span key={q} className="flex items-center rounded-full border border-white/10 bg-white/[0.06] text-sm text-white/85 backdrop-blur-md transition hover:bg-white/[0.12]">
                                    <button onClick={() => { setInput(q); setActiveQuery(q); }} className="max-w-[16rem] truncate py-2 pl-4 pr-2">{q}</button>
                                    <button onClick={() => removeRecent(q)} aria-label={`Remove ${q}`} className="mr-1.5 grid h-6 w-6 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white">
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                </div>

                <section className="mt-16" aria-live="polite">
                    {showResults ? (
                        <>
                            {!searching && results.length > 0 && (
                                <p className="mb-6 text-center text-sm text-white/55">
                                    {(data?.pages[0]?.total_results ?? results.length).toLocaleString()} results for &ldquo;{activeQuery}&rdquo;
                                </p>
                            )}
                            <div className={GRID}>
                                {searching ? <Skeletons /> : results.map((r) => (
                                    <PosterCard key={`${r.media_type}-${r.id}`} item={r as unknown as MediaItem} type={r.media_type} className="w-full" />
                                ))}
                                {isFetchingNextPage && <Skeletons n={6} />}
                            </div>
                            {!searching && results.length === 0 && (
                                <div className="py-16 text-center">
                                    <p className="text-lg font-medium">No results for &ldquo;{activeQuery}&rdquo;</p>
                                    <p className="mt-1 text-sm text-white/55">Check the spelling or try another title.</p>
                                </div>
                            )}
                            <div ref={sentinelRef} className="h-px" />
                        </>
                    ) : (
                        <>
                            <h2 className="mb-8 text-center text-xl font-semibold md:text-2xl">Trending Today</h2>
                            <div className={GRID}>
                                {trendingLoading ? <Skeletons /> : trending.map((m) => (
                                    <PosterCard key={`${m.media_type}-${m.id}`} item={m} type={m.media_type as 'movie' | 'tv'} className="w-full" />
                                ))}
                            </div>
                        </>
                    )}
                </section>
            </main>
            <Footer />
            <BackToTop />
        </AmbientShell>
    );
}

export default function SearchPage() {
    return (
        <Suspense fallback={null}>
            <SearchContent />
        </Suspense>
    );
}
