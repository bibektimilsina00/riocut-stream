'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Dices, WandSparkles } from 'lucide-react';

import Footer from '@/components/Footer';
import Hero from '@/components/home/Hero';
import PickAssistant from '@/components/home/PickAssistant';
import Dropdown from '@/components/home/Dropdown';
import { AmbientShell, BackToTop } from '@/components/home/Ambient';
import { useStreamingServices } from '@/components/home/Row';
import PosterGrid, { gridKey, type GridData } from '@/components/home/PosterGrid';
import type { DropdownOption } from '@/components/home/Dropdown';
import { MOVIE_GENRES, TV_GENRES, tmdb, titleOf } from '@/components/home/tmdb';
import { getImageUrl } from '@/lib/api/tmdb';
import type { MediaItem } from '@/lib/api/tmdb';

type Page = { page: number; total_pages: number; results: MediaItem[] };

const TODAY = new Date().toISOString().slice(0, 10);
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: THIS_YEAR - 1959 }, (_, i) => String(THIS_YEAR - i));

type Params = Record<string, string | number>;
type Sorts = Record<string, { label: string; params: Params }>;

/** Everything that differs between the Movies and Shows pages. */
const CONFIG = {
    movie: {
        title: 'Movies',
        noun: 'movie',
        genres: MOVIE_GENRES,
        yearParam: 'primary_release_year',
        hero: 'trending/movie/day',
        sorts: {
            popular: { label: 'Popular', params: { sort_by: 'popularity.desc' } },
            top: { label: 'Top Rated', params: { sort_by: 'vote_average.desc', 'vote_count.gte': 500 } },
            new: { label: 'Newest', params: { sort_by: 'primary_release_date.desc', 'primary_release_date.lte': TODAY, 'vote_count.gte': 20 } },
            revenue: { label: 'Box Office', params: { sort_by: 'revenue.desc' } },
        } as Sorts,
        // Landscape row under the title
        strip: { title: 'Upcoming', badge: 'Coming Soon', path: 'movie/upcoming', params: { region: 'US' } as Params, keep: (m: MediaItem) => 'release_date' in m && m.release_date > TODAY },
        assistant: true, // Riocut Picks recommends movies only
    },
    tv: {
        title: 'Shows',
        noun: 'show',
        genres: TV_GENRES,
        yearParam: 'first_air_date_year',
        hero: 'trending/tv/day',
        sorts: {
            popular: { label: 'Popular', params: { sort_by: 'popularity.desc' } },
            top: { label: 'Top Rated', params: { sort_by: 'vote_average.desc', 'vote_count.gte': 300 } },
            new: { label: 'Newest', params: { sort_by: 'first_air_date.desc', 'first_air_date.lte': TODAY, 'vote_count.gte': 20 } },
        } as Sorts,
        strip: { title: 'Airing This Week', badge: 'New Episodes', path: 'tv/on_the_air', params: {} as Params, keep: () => true },
        assistant: false,
    },
};

// Fixed names: Intl.DisplayNames differs between Node and browsers, which breaks hydration.
const COUNTRIES: [string, string][] = [
    ['US', 'United States'], ['IN', 'India'], ['GB', 'United Kingdom'], ['KR', 'South Korea'], ['JP', 'Japan'],
    ['FR', 'France'], ['ES', 'Spain'], ['DE', 'Germany'], ['IT', 'Italy'], ['CN', 'China'], ['HK', 'Hong Kong'],
    ['TR', 'Turkey'], ['CA', 'Canada'], ['AU', 'Australia'], ['MX', 'Mexico'], ['BR', 'Brazil'], ['NP', 'Nepal'],
];

/** Filter pill: placeholder text when empty, "• value" when set. */
function FilterPill({ label, value, options, onChange }: {
    label: string;
    value: string;
    options: DropdownOption[];
    onChange: (v: string) => void;
}) {
    const current = options.find((o) => o.value === value)?.label;
    return (
        <Dropdown
            label={label}
            value={value}
            onChange={onChange}
            width={240}
            options={[{ value: '', label: `Any ${label.toLowerCase()}` }, ...options]}
            className={`group/fp flex h-11 w-32 shrink-0 items-center justify-between gap-2 rounded-full border px-4 text-sm outline-none transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-teal-300 md:w-40 ${value ? 'border-white/30 bg-white/10' : 'border-white/15 bg-white/5'}`}
        >
            <span className="flex min-w-0 items-center gap-2">
                {current && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-300" />}
                <span className="truncate">{current ?? label}</span>
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-white/60 transition group-aria-expanded/fp:rotate-180" />
        </Dropdown>
    );
}

function StripRow({ type }: { type: 'movie' | 'tv' }) {
    const { strip } = CONFIG[type];
    const { data = [] } = useQuery({
        queryKey: ['catalog-strip', type],
        staleTime: 30 * 60_000,
        queryFn: () => tmdb<Page>(strip.path, strip.params).then((r) => r.results.filter((m) => m.backdrop_path && strip.keep(m))),
    });
    if (!data.length) return null;
    return (
        <section>
            <h2 className="mb-5 px-6 text-xl font-semibold md:px-14 md:text-2xl">{strip.title}</h2>
            <div className="flex snap-x gap-5 overflow-x-auto scroll-px-6 px-6 py-2 [scrollbar-width:none] md:scroll-px-14 md:px-14 [&::-webkit-scrollbar]:hidden">
                {data.map((m) => (
                    <Link
                        key={m.id}
                        href={`/${type}/${m.id}`}
                        className="group/up relative aspect-video w-[78vw] shrink-0 snap-start overflow-hidden rounded-2xl bg-white/5 shadow-xl shadow-black/40 sm:w-[46vw] md:w-[32vw] lg:w-[21vw]"
                    >
                        <Image src={getImageUrl(m.backdrop_path, 'w780')} alt={titleOf(m)} fill sizes="(min-width:1024px) 21vw, 46vw" className="object-cover transition duration-500 group-hover/up:scale-105" />
                        <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                        <span className="absolute bottom-3 left-3 right-3 truncate text-sm font-semibold">{titleOf(m)}</span>
                        <span className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t-lg bg-green-600 px-3 py-1 text-xs font-semibold">{strip.badge}</span>
                    </Link>
                ))}
            </div>
        </section>
    );
}

/** The Movies and Shows pages: hero, filters (floating once scrolled), a landscape strip, endless grid. */
export default function CatalogPage({ type }: { type: 'movie' | 'tv' }) {
    const cfg = CONFIG[type];
    const router = useRouter();
    const [ambient, setAmbient] = useState<string | null>(null);
    const [genre, setGenre] = useState('');
    const [year, setYear] = useState('');
    const [sort, setSort] = useState('popular');
    const [provider, setProvider] = useState('');
    const [country, setCountry] = useState('');
    const [rolling, setRolling] = useState(false);
    const [assistant, setAssistant] = useState(false);
    const [floating, setFloating] = useState(false);
    const barSpot = useRef<HTMLDivElement>(null);
    const grid = useRef<HTMLDivElement>(null);

    const { data: services = [] } = useStreamingServices();
    const { data: trending = [] } = useQuery({
        queryKey: ['catalog-hero', type],
        staleTime: 10 * 60_000,
        queryFn: () => tmdb<Page>(cfg.hero).then((r) => r.results.filter((m) => m.backdrop_path && m.overview).slice(0, 8)),
    });
    const onColor = useCallback((c: string) => setAmbient(c), []);

    const params = useMemo(() => {
        const p: Params = { ...cfg.sorts[sort].params };
        if (genre) p.with_genres = genre;
        if (year) p[cfg.yearParam] = year;
        if (provider) Object.assign(p, { with_watch_providers: provider, watch_region: 'US' });
        if (country) p.with_origin_country = country;
        return p;
    }, [cfg, genre, year, sort, provider, country]);

    const queryClient = useQueryClient();

    // Once the filter bar's spot scrolls above the screen, the bar floats at the bottom.
    useEffect(() => {
        const el = barSpot.current;
        if (!el) return;
        const io = new IntersectionObserver(([e]) => setFloating(!e.isIntersecting && e.boundingClientRect.top < 0));
        io.observe(el);
        return () => io.disconnect();
    }, []);

    const change = (set: (v: string) => void) => (v: string) => {
        set(v);
        if (floating) grid.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    /** Random title matching the current filters. */
    const surprise = async () => {
        if (rolling) return;
        setRolling(true);
        try {
            const total = queryClient.getQueryData<GridData>(gridKey(type, params))?.pages[0]?.total_pages ?? 1;
            const pages = Math.min(total, 50);
            const r = await tmdb<Page>(`discover/${type}`, { ...params, page: 1 + Math.floor(Math.random() * pages) });
            const list = r.results.filter((m) => m.poster_path);
            if (list.length) router.push(`/${type}/${list[Math.floor(Math.random() * list.length)].id}`);
        } finally {
            setRolling(false);
        }
    };

    const bar = (
        <div className="flex items-center gap-2.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
                onClick={surprise}
                aria-label={`Random ${cfg.noun}`}
                title={`Random ${cfg.noun}`}
                className="group/dice relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/5 transition hover:bg-white/15 active:scale-90"
            >
                <Dices className={`h-5 w-5 transition-transform duration-500 group-hover/dice:rotate-[20deg] ${rolling ? 'animate-[dice-roll_0.6s_ease-in-out_infinite]' : ''}`} />
            </button>
            <FilterPill label="Genre" value={genre} onChange={change(setGenre)} options={cfg.genres.map((g) => ({ value: String(g.id), label: g.name }))} />
            <FilterPill label="Year" value={year} onChange={change(setYear)} options={YEARS.map((y) => ({ value: y, label: y }))} />
            <FilterPill
                label="Sort"
                value={sort}
                onChange={change((v) => setSort(v || 'popular'))}
                options={Object.entries(cfg.sorts).map(([value, s]) => ({ value, label: s.label }))}
            />
            <FilterPill label="Provider" value={provider} onChange={change(setProvider)} options={services.map((s) => ({ value: String(s.provider_id), label: s.provider_name, icon: <Image src={getImageUrl(s.logo_path, 'w92')} alt="" width={36} height={36} className="h-full w-full object-cover" /> }))} />
            <FilterPill label="Country" value={country} onChange={change(setCountry)} options={COUNTRIES.map(([value, label]) => ({ value, label }))} />
            {cfg.assistant && <button
                onClick={() => setAssistant((o) => !o)}
                aria-expanded={assistant}
                className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-gradient-to-r from-teal-300 to-cyan-400 px-4 text-sm font-semibold text-black shadow-lg shadow-teal-500/20 transition hover:brightness-110 active:scale-95"
            >
                <WandSparkles className="h-4 w-4" /> Help me pick
            </button>}
        </div>
    );

    return (
        <AmbientShell color={ambient}>
            <div className="-mt-[88px]">
                <Hero items={trending} onColor={onColor} />
            </div>

            <main className="relative z-10 -mt-[12vh] space-y-12">
                <div className="flex flex-col gap-6 px-6 md:px-14 lg:flex-row lg:items-end lg:justify-between">
                    <h1 className="text-5xl font-bold tracking-tight md:text-6xl">{cfg.title}</h1>
                    <div ref={barSpot} className="h-11 min-w-0">
                        <div
                            className={floating
                                ? 'fixed inset-x-0 bottom-24 z-40 lg:bottom-6 mx-auto w-fit max-w-[calc(100vw-1.5rem)] animate-[bar-in_0.3s_ease-out] rounded-full border border-white/10 bg-black/55 p-2 shadow-2xl shadow-black/50 backdrop-blur-xl'
                                : ''}
                        >
                            {bar}
                        </div>
                    </div>
                </div>

                <StripRow type={type} />

                <section ref={grid} className="scroll-mt-28 px-6 md:px-14">
                    <PosterGrid type={type} params={params} empty={`No ${cfg.noun}s match these filters.`} />
                </section>
            </main>

            <Footer />
            <BackToTop />
            {cfg.assistant && <PickAssistant open={assistant} onClose={() => setAssistant(false)} />}
            <style>{'@keyframes dice-roll{0%{transform:rotate(0)}50%{transform:rotate(180deg) scale(.85)}100%{transform:rotate(360deg)}}@keyframes bar-in{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}'}</style>
        </AmbientShell>
    );
}
