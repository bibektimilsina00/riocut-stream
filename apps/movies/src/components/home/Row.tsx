'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pencil, Play, Star, X } from 'lucide-react';
import { getImageUrl } from '@/lib/api/tmdb';
import type { MediaItem } from '@/lib/api/tmdb';
import { tmdb, mediaType, titleOf, yearOf } from './tmdb';

/** True once the element has come within a screen of the viewport, so rows below the fold load lazily. */
function useNearViewport<T extends Element>() {
    const ref = useRef<T>(null);
    const [near, setNear] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el || near) return;
        const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '100% 0px' });
        io.observe(el);
        return () => io.disconnect();
    }, [near]);
    return [ref, near] as const;
}

const ROW_CARD = 'w-[42vw] shrink-0 snap-start sm:w-[28vw] md:w-[20vw] lg:w-[13.2vw]';

/** `className` sets the card's width; the default sizes it for a horizontal row. */
export function PosterCard({ item, type, className = ROW_CARD }: { item: MediaItem; type: 'movie' | 'tv'; className?: string }) {
    const title = titleOf(item);
    return (
        <Link
            href={`/${type}/${item.id}`}
            className={`group/card relative block aspect-[2/3] overflow-hidden rounded-2xl bg-white/5 shadow-xl shadow-black/40 transition duration-300 hover:z-10 hover:scale-[1.04] ${className}`}
        >
            {item.poster_path && (
                <Image
                    src={getImageUrl(item.poster_path, 'w500')}
                    alt={title}
                    fill
                    sizes="(min-width:1024px) 14vw, (min-width:768px) 20vw, 42vw"
                    className="object-cover"
                />
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/55 p-3 text-center opacity-0 transition duration-300 group-hover/card:opacity-100">
                <span className="mb-3 grid h-14 w-14 place-items-center rounded-full bg-white shadow-lg">
                    <Play className="ml-1 h-6 w-6 fill-black text-black" />
                </span>
                <span className="line-clamp-2 font-semibold text-white">{title}</span>
                <span className="flex items-center gap-2 text-sm text-white/80">
                    {yearOf(item)}
                    {item.vote_average > 0 && (
                        <span className="flex items-center gap-1">
                            <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                            {item.vote_average.toFixed(1)}
                        </span>
                    )}
                </span>
            </div>
        </Link>
    );
}

/** A titled, horizontally scrolling row of posters. Pass `items`, or `path`+`params` to fetch them when scrolled near. */
export function Row({
    title, href, type, items, path, params,
}: {
    title: ReactNode;
    href?: string;
    /** Omit for mixed rows; each item's own media_type is used. */
    type?: 'movie' | 'tv';
    items?: MediaItem[];
    path?: string;
    params?: Record<string, string | number>;
}) {
    const [ref, near] = useNearViewport<HTMLElement>();
    const scroller = useRef<HTMLDivElement>(null);
    const [edge, setEdge] = useState({ start: true, end: false });

    const { data } = useQuery({
        queryKey: ['home-row', path, params],
        enabled: near && !!path && !items,
        staleTime: 10 * 60_000,
        queryFn: () => tmdb<{ results: MediaItem[] }>(path!, params).then((r) => r.results),
    });
    const list = (items ?? data ?? []).filter((m) => m.poster_path);

    const onScroll = () => {
        const el = scroller.current;
        if (el) setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
    };
    const page = (dir: 1 | -1) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.85, behavior: 'smooth' });

    const heading = (
        <h2 className="flex items-center gap-1 text-xl font-semibold text-white md:text-2xl">
            {title}
            {href && typeof title === 'string' && <ChevronRight className="h-5 w-5 text-white/70 transition group-hover/title:translate-x-0.5" />}
        </h2>
    );

    return (
        <section ref={ref} className="group/row relative">
            <div className="mb-5 flex items-center justify-between gap-4 px-6 md:px-14">
                {href && typeof title === 'string'
                    ? <Link href={href} className="group/title inline-block">{heading}</Link>
                    : heading}
                {/* A title with its own controls (a dropdown) can't sit inside a link; give it a separate one. */}
                {href && typeof title !== 'string' && (
                    <Link href={href} className="flex shrink-0 items-center gap-0.5 text-sm font-medium text-white/60 transition hover:text-white">
                        See all <ChevronRight className="h-4 w-4" />
                    </Link>
                )}
            </div>

            <div
                ref={scroller}
                onScroll={onScroll}
                className="flex snap-x gap-5 overflow-x-auto scroll-px-6 px-6 py-3 [scrollbar-width:none] md:scroll-px-14 md:px-14 [&::-webkit-scrollbar]:hidden"
            >
                {list.length
                    ? list.map((m) => <PosterCard key={`${mediaType(m)}-${m.id}`} item={m} type={type ?? mediaType(m)} />)
                    : Array.from({ length: 8 }, (_, i) => (
                        <div key={i} className="aspect-[2/3] w-[42vw] shrink-0 shimmer rounded-2xl sm:w-[28vw] md:w-[20vw] lg:w-[13.2vw]" />
                    ))}
            </div>

            {!edge.start && (
                <button onClick={() => page(-1)} aria-label="Scroll left" className="absolute left-2 top-1/2 hidden h-12 w-12 place-items-center rounded-full text-white opacity-0 transition group-hover/row:opacity-100 md:grid">
                    <ChevronLeft className="h-9 w-9 drop-shadow-lg" />
                </button>
            )}
            {!edge.end && list.length > 0 && (
                <button onClick={() => page(1)} aria-label="Scroll right" className="absolute right-2 top-1/2 hidden h-12 w-12 place-items-center rounded-full text-white opacity-0 transition group-hover/row:opacity-100 md:grid">
                    <ChevronRight className="h-9 w-9 drop-shadow-lg" />
                </button>
            )}
        </section>
    );
}

export interface StreamingService { provider_id: number; provider_name: string; logo_path: string }

// The services shown, in order. Logos come from TMDB's watch-provider list.
export const SERVICE_IDS = [8, 9, 337, 350, 15, 1899, 531, 386, 283, 43, 526, 34];

export function useStreamingServices() {
    return useQuery({
        queryKey: ['streaming-services'],
        staleTime: 24 * 3600_000,
        queryFn: async () => {
            const r = await tmdb<{ results: StreamingService[] }>('watch/providers/movie', { watch_region: 'US' });
            const byId = new Map(r.results.map((s) => [s.provider_id, s]));
            return SERVICE_IDS.map((id) => byId.get(id)).filter((s): s is StreamingService => !!s);
        },
    });
}

/** "Browse by Provider": each logo opens that service's page. */
export function ServiceStrip({ services }: { services: StreamingService[] }) {
    return (
        <section>
            <h2 className="mb-5 px-6 text-xl font-semibold text-white md:px-14 md:text-2xl">Browse by Provider</h2>
            <div className="flex gap-8 overflow-x-auto px-6 pb-2 pt-1 [scrollbar-width:none] md:px-14 [&::-webkit-scrollbar]:hidden">
                {services.map((s) => (
                    <Link key={s.provider_id} href={`/provider/${s.provider_id}`} className="group/svc w-24 shrink-0 text-center md:w-28">
                        <span className="relative mb-3 block aspect-square overflow-hidden rounded-[22%] shadow-lg shadow-black/40 ring-2 ring-white/10 transition duration-300 group-hover/svc:scale-105 group-hover/svc:ring-white/60">
                            <Image src={getImageUrl(s.logo_path, 'w154')} alt="" fill sizes="112px" className="object-cover" />
                        </span>
                        <span className="line-clamp-2 text-sm font-medium text-white/80 group-hover/svc:text-white">{s.provider_name}</span>
                    </Link>
                ))}
            </div>
        </section>
    );
}

export type ContinueItem = MediaItem & { media_type: 'movie' | 'tv'; progress?: number; season?: number; episode?: number; runtime?: number; secondsLeft?: number };

function duration(sec: number) {
    const m = Math.max(1, Math.round(sec / 60));
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

function continueLabel(i: ContinueItem) {
    const ep = i.media_type === 'tv' && i.season && i.episode ? `S${i.season} · E${i.episode}` : '';
    const time = i.secondsLeft ? `${duration(i.secondsLeft)} left` : i.runtime && !ep ? duration(i.runtime * 60) : '';
    return [ep, time].filter(Boolean).join(' · ') || 'Resume';
}

/** "Continue Watching Movies/Shows": wide backdrop cards with what's left to watch. */
export function ContinueRow({ items, onRemove }: { items: ContinueItem[]; onRemove: (i: ContinueItem) => void }) {
    const [editing, setEditing] = useState(false);
    useEffect(() => { if (!items.length) setEditing(false); }, [items.length]);
    if (!items.length) return null;
    return (
        <section>
            <div className="mb-5 flex items-center justify-between px-6 md:px-14">
                <Link href="/continue-watching" className="group/h flex items-center gap-1 text-xl font-semibold text-white md:text-2xl">
                    Continue Watching <ChevronRight className="h-5 w-5 text-white/60 transition group-hover/h:translate-x-0.5" />
                </Link>
                <button
                    onClick={() => setEditing((e) => !e)}
                    aria-pressed={editing}
                    aria-label={editing ? 'Done editing' : 'Edit Continue Watching'}
                    className={`grid h-10 shrink-0 place-items-center rounded-full text-sm font-medium transition ${editing ? 'bg-white px-4 text-black' : 'w-10 text-white/70 hover:bg-white/10 hover:text-white'}`}
                >
                    {editing ? 'Done' : <Pencil className="h-5 w-5" />}
                </button>
            </div>
            <div className="flex snap-x gap-5 overflow-x-auto scroll-px-6 px-6 py-2 [scrollbar-width:none] md:scroll-px-14 md:px-14 [&::-webkit-scrollbar]:hidden">
                {items.map((i) => {
                    const href = i.media_type === 'tv'
                        ? `/tv/${i.id}/watch?season=${i.season ?? 1}&episode=${i.episode ?? 1}`
                        : `/movie/${i.id}/watch`;
                    return (
                        <div key={`${i.media_type}-${i.id}`} className={`group/cw relative w-[72vw] shrink-0 snap-start transition sm:w-[44vw] md:w-[30vw] lg:w-[19vw] ${editing ? 'motion-safe:animate-[cw-wiggle_0.3s_ease-in-out_infinite_alternate]' : ''}`}>
                            <Link href={href} className={`block ${editing ? 'pointer-events-none' : ''}`} tabIndex={editing ? -1 : undefined}>
                                <span className="relative block aspect-video overflow-hidden rounded-2xl bg-white/5 shadow-xl shadow-black/40">
                                    {(i.backdrop_path || i.poster_path) && (
                                        <Image
                                            src={getImageUrl(i.backdrop_path || i.poster_path, 'w780')}
                                            alt=""
                                            fill
                                            sizes="(min-width:1024px) 20vw, (min-width:640px) 44vw, 72vw"
                                            className="object-cover transition duration-500 group-hover/cw:scale-105"
                                        />
                                    )}
                                    <span className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition group-hover/cw:opacity-100">
                                        <span className="grid h-12 w-12 place-items-center rounded-full bg-white"><Play className="ml-0.5 h-5 w-5 fill-black text-black" /></span>
                                    </span>
                                    {/* thin progress line along the bottom edge */}
                                    <span className="absolute inset-x-0 bottom-0 h-1 bg-white/20">
                                        <span className="block h-full bg-white" style={{ width: `${Math.min(100, Math.max(2, i.progress ?? 0))}%` }} />
                                    </span>
                                </span>
                                <span className="mt-3 block truncate text-base font-medium text-white">{titleOf(i)}</span>
                                <span className="block text-sm text-white/55">{continueLabel(i)}</span>
                            </Link>
                            {editing && (
                                <button
                                    onClick={() => onRemove(i)}
                                    aria-label={`Remove ${titleOf(i)} from Continue Watching`}
                                    className="absolute -right-2 -top-2 grid h-8 w-8 animate-[notice-in_0.2s_ease-out] place-items-center rounded-full bg-white text-black shadow-lg transition hover:scale-110"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            )}
                        </div>
                    );
                })}
            </div>
            <style>{'@keyframes cw-wiggle{from{transform:rotate(-0.6deg)}to{transform:rotate(0.6deg)}}@keyframes notice-in{from{opacity:0}to{opacity:1}}'}</style>
        </section>
    );
}
