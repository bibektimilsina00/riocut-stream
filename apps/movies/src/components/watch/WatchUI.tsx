'use client';

import { trackEvent } from '@riocut/analytics/tracker';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import Dropdown from '@/components/home/Dropdown';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronDown, ChevronLeft, ChevronRight, Info, Play, ShieldCheck, Star, TriangleAlert, X } from 'lucide-react';
import { getImageUrl } from '@/lib/api/tmdb';

export interface ServerOption { id: string; slug: string; name: string; subtitleParam?: string | null; languages?: string[] }
type Flag = string | null | undefined;

/** Rounded player with a calm loading cover: blurred backdrop, pulsing play mark, server name. */
export function PlayerFrame({ src, title, loading, serverName, backdrop, onLoad }: {
    src?: string; title: string; loading: boolean; serverName?: string; backdrop?: string | null; onLoad: () => void;
}) {
    // The iframe only reloads (and fires onLoad) when its address changes. A setting that leaves the
    // address as it was (e.g. subtitles on a server that can't preset them) must not leave the cover up.
    const [loadedSrc, setLoadedSrc] = useState<string>();
    useEffect(() => {
        if (loading && src && src === loadedSrc) onLoad();
    }, [loading, src, loadedSrc, onLoad]);
    const done = () => { setLoadedSrc(src); onLoad(); };
    return (
        <div className="relative mx-auto aspect-video w-full max-w-[calc((100svh-7.5rem)*16/9)] overflow-hidden rounded-3xl bg-black shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)] ring-1 ring-white/10">
            {src && (
                <iframe
                    key={src}
                    src={src}
                    scrolling="no"
                    className="absolute inset-0 h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    title={title}
                    referrerPolicy="origin"
                    onLoad={done}
                    onError={done}
                />
            )}
            <div className={`pointer-events-none absolute inset-0 grid place-items-center transition-opacity duration-500 ${loading ? 'opacity-100' : 'opacity-0'}`}>
                {backdrop && <Image src={getImageUrl(backdrop, 'w780')} alt="" fill sizes="100vw" className="scale-110 object-cover blur-2xl brightness-50" />}
                <div className="relative text-center">
                    <span className="relative mx-auto grid h-20 w-20 place-items-center">
                        <span className="absolute inset-0 rounded-full bg-white/20 motion-safe:animate-ping" />
                        <span className="relative grid h-16 w-16 place-items-center rounded-full bg-white shadow-2xl">
                            <Play className="ml-1 h-7 w-7 fill-black text-black" />
                        </span>
                    </span>
                    <p className="mt-6 text-lg font-semibold">Starting {serverName ?? 'player'}…</p>
                    <p className="mt-1 text-sm text-white/60">Not starting? Pick another server below.</p>
                </div>
            </div>
        </div>
    );
}

const FLAG: Record<string, [string, string]> = {
    'title-best': ['Best for this title', 'text-emerald-400'],
    reliable: ['Reliable', 'text-emerald-400'],
    unreliable: ['Unstable', 'text-amber-400'],
};

/** Teal disc for the current server: a play mark with a soft pulse (spinner while it loads). */
const PlayingDisc = ({ loading, size = 'h-10 w-10' }: { loading: boolean; size?: string }) => (
    <span className={`relative grid ${size} shrink-0 place-items-center rounded-full bg-gradient-to-br from-teal-300 to-cyan-500 text-black`}>
        {!loading && <span className="absolute inset-0 rounded-full bg-teal-300/40 motion-safe:animate-[srv-pulse_2s_ease-out_infinite]" />}
        {loading
            ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-black/25 border-t-black" />
            : <Play className="relative ml-0.5 h-4 w-4 fill-black" />}
    </span>
);

/**
 * Slim bar under the player: the server playing (opens a panel of every server as tiles) and a
 * one-tap "Try next server".
 */
export function ServerBar({ providers, current, onSelect, flagOf, loading = false }: {
    providers: ServerOption[]; current: number; onSelect: (i: number) => void; flagOf: (slug: string) => Flag; loading?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; max: number } | null>(null);
    const root = useRef<HTMLDivElement>(null);
    const panel = useRef<HTMLDivElement>(null);

    // Fixed to the window and drawn over the whole page, so nothing covers or clips it. Opens below
    // when there's room, otherwise toward the bigger side, never taller than the space it has.
    useLayoutEffect(() => {
        if (!open) return;
        const measure = () => {
            const bar = root.current?.getBoundingClientRect();
            if (!bar) return;
            const want = Math.min(440, 62 + providers.length * 56);
            const below = window.innerHeight - bar.bottom - 20;
            const above = bar.top - 100; // clear of the floating nav
            const up = below < want && above > below;
            const width = Math.min(460, bar.width);
            setPos({ left: bar.left, width, max: Math.min(want, Math.max(140, up ? above : below)), ...(up ? { bottom: window.innerHeight - bar.top + 8 } : { top: bar.bottom + 8 }) });
        };
        measure();
        window.addEventListener('scroll', measure, { passive: true });
        window.addEventListener('resize', measure);
        return () => { window.removeEventListener('scroll', measure); window.removeEventListener('resize', measure); };
    }, [open, providers.length]);

    useEffect(() => {
        if (!open) return;
        const onDown = (e: PointerEvent) => {
            const t = e.target as Node;
            if (!root.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('pointerdown', onDown);
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
    }, [open]);

    if (!providers.length) return null;
    const active = providers[current];
    const activeFlag = FLAG[flagOf(active.slug) ?? ''];
    const pick = (i: number, how: 'list' | 'next') => {
        if (i !== current) trackEvent('server_switch', { from: active.slug, to: providers[i].slug, how });
        onSelect(i);
        setOpen(false);
    };
    const up = pos?.bottom !== undefined;

    return (
        <div ref={root} className="relative mx-auto mt-3 w-full max-w-[calc((100svh-7.5rem)*16/9)]">
            <div className="flex items-center justify-between gap-3 rounded-full border border-white/10 bg-black/30 p-1.5 backdrop-blur-xl">
                <button
                    onClick={() => setOpen((o) => !o)}
                    aria-expanded={open}
                    aria-haspopup="listbox"
                    aria-label={`Server: ${active.name}. Choose another`}
                    className="group/srv flex h-11 min-w-0 items-center gap-3 rounded-full pl-1 pr-4 text-sm transition hover:bg-white/10"
                >
                    <PlayingDisc loading={loading} size="h-9 w-9" />
                    <span className="truncate font-semibold">{active.name}</span>
                    {activeFlag && <span className={`hidden text-xs font-medium sm:inline ${activeFlag[1]}`}>{activeFlag[0]}</span>}
                    <span className="hidden text-white/40 sm:inline">· Server {current + 1} of {providers.length}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-white/50 transition duration-300 ${open ? 'rotate-180' : ''}`} />
                </button>
                <button
                    onClick={() => pick((current + 1) % providers.length, 'next')}
                    className="group/next flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-5 text-sm font-semibold text-black transition hover:bg-white/85 active:scale-95"
                >
                    <span className="hidden sm:inline">Not playing?</span> Try next server <ChevronRight className="h-4 w-4 transition group-hover/next:translate-x-0.5" />
                </button>
            </div>

            {open && pos && createPortal(
                <div
                    ref={panel}
                    role="listbox"
                    aria-label="Choose a server"
                    style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.max }}
                    className={`fixed z-[60] flex flex-col overflow-hidden rounded-3xl border border-white/10 bg-neutral-900/90 text-white shadow-[0_30px_70px_-15px_rgba(0,0,0,0.9)] backdrop-blur-2xl backdrop-saturate-150 ${up ? 'origin-bottom animate-[srv-up_0.2s_ease-out]' : 'origin-top animate-[srv-in_0.2s_ease-out]'}`}
                >
                    <div className="flex items-center justify-between gap-3 py-2.5 pl-5 pr-2.5">
                        <p className="text-sm font-semibold">Choose a server <span className="font-normal text-white/40">· {providers.length}</span></p>
                        <button onClick={() => setOpen(false)} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white">
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {providers.map((p, i) => {
                            const on = i === current;
                            const flag = FLAG[flagOf(p.slug) ?? ''];
                            return (
                                <button
                                    key={p.id}
                                    role="option"
                                    aria-selected={on}
                                    ref={on ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                                    onClick={() => pick(i, 'list')}
                                    className={`group/row flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left outline-none transition duration-200 focus-visible:bg-white/[0.09] ${on ? 'bg-white/[0.08]' : 'hover:bg-white/[0.09] hover:shadow-[0_10px_28px_-8px_rgba(0,0,0,0.8)]'}`}
                                >
                                    {on ? <PlayingDisc loading={loading} size="h-9 w-9" /> : (
                                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/[0.06] text-[13px] font-semibold tabular-nums text-white/50 transition-colors duration-200 group-hover/row:bg-white/15 group-hover/row:text-white">
                                            <span className="group-hover/row:hidden">{i + 1}</span>
                                            <Play className="ml-0.5 hidden h-3.5 w-3.5 fill-current group-hover/row:block" />
                                        </span>
                                    )}
                                    <span className={`min-w-0 flex-1 truncate font-medium transition-colors ${on ? 'text-white' : 'text-white/75 group-hover/row:text-white'}`}>{p.name}</span>
                                    {on
                                        ? <span className="shrink-0 text-xs font-medium text-teal-300">{loading ? 'Loading…' : 'Playing'}</span>
                                        : flag && (
                                            <span className={`flex shrink-0 items-center gap-1 text-xs font-medium ${flag[1]}`}>
                                                {flagOf(p.slug) === 'unreliable' ? <TriangleAlert className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                                                {flag[0]}
                                            </span>
                                        )}
                                </button>
                            );
                        })}
                    </div>
                </div>,
                document.body,
            )}
            <style>{'@keyframes srv-in{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}@keyframes srv-pulse{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.6);opacity:0}}@keyframes srv-up{from{opacity:0;transform:translateY(6px) scale(.98)}to{opacity:1;transform:none}}'}</style>
        </div>
    );
}

/** Title block under the player: title (to the details page), meta line, short overview. */
export function WatchInfo({ href, title, subtitle, year, runtime, rating, genres, overview }: {
    href: string; title: string; subtitle?: string; year?: string; runtime?: string | null; rating?: number; genres?: string[]; overview?: string;
}) {
    const [more, setMore] = useState(false);
    return (
        <section className="min-w-0">
            {subtitle && <p className="mb-1 text-sm font-medium uppercase tracking-[0.15em] text-white/50">{subtitle}</p>}
            <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                <Link href={href} className="hover:underline hover:decoration-white/30 hover:underline-offset-8">{title}</Link>
            </h1>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-white/70">
                {[year, runtime, ...(genres ?? []).slice(0, 3)].filter(Boolean).map((t, i) => (
                    <span key={i} className="flex items-center gap-3">{i > 0 && <span className="h-1 w-1 rounded-full bg-white/40" />}{t}</span>
                ))}
                {!!rating && <span className="flex items-center gap-1 pl-1"><Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />{rating.toFixed(1)}</span>}
            </p>
            {overview && (
                <div className="mt-4 max-w-3xl leading-relaxed text-white/75">
                    <p className={more ? '' : 'line-clamp-3'}>{overview}</p>
                    {overview.length > 240 && (
                        <button onClick={() => setMore((m) => !m)} className="mt-1 text-sm font-medium text-white/50 hover:text-white">{more ? 'Show less' : 'Read more'}</button>
                    )}
                </div>
            )}
            <Link href={href} className="mt-5 inline-flex h-10 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 text-sm font-medium backdrop-blur-md transition hover:bg-white/20">
                <Info className="h-4 w-4" /> More details
            </Link>
        </section>
    );
}

export interface EpisodeOption { id: number; episode_number: number; name: string; still_path: string | null; runtime?: number | null; overview?: string }

/** Season dropdown, previous/next, and a scrolling strip of episode cards (the playing one stays in view). */
export function EpisodePicker({ seasons, season, episode, episodes, fallbackCount, loading, onSeason, onEpisode, backdrop }: {
    seasons: { season_number: number; name: string; episode_count: number }[];
    season: number; episode: number; episodes: EpisodeOption[]; fallbackCount: number; loading: boolean;
    onSeason: (n: number) => void; onEpisode: (n: number) => void; backdrop?: string | null;
}) {
    const strip = useRef<HTMLDivElement>(null);
    const list: EpisodeOption[] = episodes.length ? episodes
        : Array.from({ length: fallbackCount }, (_, i) => ({ id: i, episode_number: i + 1, name: `Episode ${i + 1}`, still_path: null }));
    const last = list[list.length - 1]?.episode_number ?? 1;
    const seasonIdx = seasons.findIndex((x) => x.season_number === season);

    useEffect(() => {
        const el = strip.current?.querySelector<HTMLElement>('[aria-current="true"]');
        if (el && strip.current) strip.current.scrollTo({ left: el.offsetLeft - strip.current.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
    }, [episode, episodes]);

    const prev = () => (episode > 1 ? onEpisode(episode - 1) : seasonIdx > 0 && onSeason(seasons[seasonIdx - 1].season_number));
    const next = () => (episode < last ? onEpisode(episode + 1) : seasonIdx < seasons.length - 1 && onSeason(seasons[seasonIdx + 1].season_number));
    const atStart = episode <= 1 && seasonIdx <= 0;
    const atEnd = episode >= last && seasonIdx >= seasons.length - 1;

    return (
        <section>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <Dropdown
                    label="Season"
                    value={String(season)}
                    onChange={(v) => onSeason(Number(v))}
                    width={240}
                    options={seasons.map((x) => ({ value: String(x.season_number), label: `${x.name} · ${x.episode_count} ep` }))}
                    className="group/sd flex h-11 items-center gap-2 rounded-full border border-white/15 bg-white/10 pl-5 pr-4 text-lg font-semibold backdrop-blur-md transition hover:bg-white/15"
                >
                    {seasons[seasonIdx]?.name ?? `Season ${season}`}
                    <ChevronDown className="h-4 w-4 text-white/60 transition group-aria-expanded/sd:rotate-180" />
                </Dropdown>
                <div className="flex gap-2">
                    <button onClick={prev} disabled={atStart} className="flex h-11 items-center gap-1 rounded-full border border-white/15 bg-white/10 pl-3 pr-4 text-sm font-medium backdrop-blur-md transition hover:bg-white/20 disabled:opacity-35">
                        <ChevronLeft className="h-4 w-4" /> Previous
                    </button>
                    <button onClick={next} disabled={atEnd} className="flex h-11 items-center gap-1 rounded-full bg-white pl-4 pr-3 text-sm font-semibold text-black transition hover:bg-white/85 disabled:opacity-35">
                        Next episode <ChevronRight className="h-4 w-4" />
                    </button>
                </div>
            </div>
            <div ref={strip} className="-mx-4 flex snap-x gap-4 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] md:-mx-10 md:scroll-px-10 md:px-10 [&::-webkit-scrollbar]:hidden">
                {loading
                    ? Array.from({ length: 5 }, (_, i) => <div key={i} className="shimmer aspect-video w-64 shrink-0 rounded-2xl md:w-72" />)
                    : list.map((e) => {
                        const on = e.episode_number === episode;
                        const still = e.still_path ?? backdrop;
                        return (
                            <button key={e.id} onClick={() => onEpisode(e.episode_number)} aria-current={on} className="group/ep w-64 shrink-0 snap-start text-left md:w-72">
                                <span className={`relative block aspect-video overflow-hidden rounded-2xl bg-white/5 transition ${on ? 'ring-2 ring-white' : 'ring-1 ring-white/10 group-hover/ep:ring-white/40'}`}>
                                    {still && <Image src={getImageUrl(still, 'w300')} alt="" fill sizes="288px" className={`object-cover transition duration-500 group-hover/ep:scale-105 ${e.still_path ? '' : 'opacity-40 blur-sm'}`} />}
                                    <span className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                                    <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-0.5 text-xs font-semibold backdrop-blur">E{e.episode_number}</span>
                                    {on && <span className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-black"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Playing</span>}
                                    {e.runtime ? <span className="absolute bottom-2.5 right-3 text-xs text-white/80">{e.runtime}m</span> : null}
                                </span>
                                <span className={`mt-2.5 block truncate font-medium ${on ? 'text-white' : 'text-white/80'}`}>{e.name}</span>
                            </button>
                        );
                    })}
            </div>
        </section>
    );
}
