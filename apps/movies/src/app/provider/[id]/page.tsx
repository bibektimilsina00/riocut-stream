'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Film, Tv } from 'lucide-react';

import Footer from '@/components/Footer';
import BackButton from '@/components/BackButton';
import { AmbientShell, BackToTop, BASE_COLOR } from '@/components/home/Ambient';
import Dropdown from '@/components/home/Dropdown';
import PosterGrid from '@/components/home/PosterGrid';
import { useStreamingServices, type StreamingService } from '@/components/home/Row';
import { tmdb } from '@/components/home/tmdb';
import { getImageUrl } from '@/lib/api/tmdb';

const TODAY = new Date().toISOString().slice(0, 10);

// Brand colours of the featured services (TMDB provider id → hex). Others fall back to the site colour.
const BRAND: Record<number, string> = {
    8: '#E50914',    // Netflix
    9: '#00A8E1',    // Prime Video
    337: '#113CCF',  // Disney+
    350: '#8E8E93',  // Apple TV
    15: '#1CE783',   // Hulu
    1899: '#0047FF', // HBO Max
    531: '#0064FF',  // Paramount+
    386: '#F5B400',  // Peacock
    283: '#F47521',  // Crunchyroll
    43: '#7A7A7A',   // Starz
    526: '#00A3E0',  // AMC+
    34: '#C9A227',   // MGM+
};

/** Brand hex → a dark tint of the same hue for the page background (keeps white text readable). */
function darkTint(hex: string) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    const sat = max === 0 ? 0 : d / max;
    return `hsl(${Math.round(h * 60 + 360) % 360} ${Math.round(Math.min(0.7, sat) * 100)}% 13%)`;
}
const SORTS = {
    popular: 'Popular',
    top: 'Top Rated',
    new: 'Newest',
} as const;
type Sort = keyof typeof SORTS;

function sortParams(sort: Sort, type: 'movie' | 'tv'): Record<string, string | number> {
    const date = type === 'movie' ? 'primary_release_date' : 'first_air_date';
    if (sort === 'top') return { sort_by: 'vote_average.desc', 'vote_count.gte': type === 'movie' ? 300 : 150 };
    if (sort === 'new') return { sort_by: `${date}.desc`, [`${date}.lte`]: TODAY, 'vote_count.gte': 10 };
    return { sort_by: 'popularity.desc' };
}

/** Movies / Shows switch; the white pill slides between the two halves. */
function TypeSwitch({ value, onChange }: { value: 'movie' | 'tv'; onChange: (v: 'movie' | 'tv') => void }) {
    return (
        <div role="tablist" className="relative grid h-11 grid-cols-2 rounded-full border border-white/10 bg-white/5 p-1">
            <span
                aria-hidden
                className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-white shadow-md transition-transform duration-500 ease-[cubic-bezier(0.65,0,0.25,1)] ${value === 'tv' ? 'translate-x-full' : ''}`}
            />
            {([['movie', 'Movies', Film], ['tv', 'Shows', Tv]] as const).map(([v, label, Icon]) => (
                <button
                    key={v}
                    role="tab"
                    aria-selected={value === v}
                    onClick={() => onChange(v)}
                    className={`relative flex items-center justify-center gap-2 px-5 text-sm font-medium transition-colors duration-300 ${value === v ? 'text-black' : 'text-white/70 hover:text-white'}`}
                >
                    <Icon className="h-4 w-4" />{label}
                </button>
            ))}
        </div>
    );
}

export default function ProviderPage() {
    const id = Number(useParams<{ id: string }>()?.id);
    const [type, setType] = useState<'movie' | 'tv'>(useSearchParams()?.get('type') === 'tv' ? 'tv' : 'movie');
    const [sort, setSort] = useState<Sort>('popular');

    const { data: services = [] } = useStreamingServices();
    // Providers outside the featured list still get a name and logo.
    const { data: all = [] } = useQuery({
        queryKey: ['all-providers'],
        staleTime: 24 * 3600_000,
        enabled: services.length > 0 && !services.some((s) => s.provider_id === id),
        queryFn: () => tmdb<{ results: StreamingService[] }>('watch/providers/movie', { watch_region: 'US' }).then((r) => r.results),
    });
    const provider = services.find((s) => s.provider_id === id) ?? all.find((s) => s.provider_id === id);
    const brand = BRAND[id];

    const params = useMemo(
        () => ({ ...sortParams(sort, type), with_watch_providers: id, watch_region: 'US' }),
        [sort, type, id],
    );

    return (
        <AmbientShell color={brand ? darkTint(brand) : BASE_COLOR}>
            {/* Brand gradient behind the whole page: two soft blobs in the service's colour, drifting slowly. */}
            <div aria-hidden className="pointer-events-none fixed inset-0 -z-[5] overflow-hidden">
                <div
                    className="absolute -left-[15%] -top-[25%] h-[85vh] w-[70vw] rounded-full opacity-55 blur-[120px] transition-[background-color] duration-1000 motion-safe:animate-[brand-drift_24s_ease-in-out_infinite_alternate]"
                    style={{ backgroundColor: brand ?? '#14b8a6' }}
                />
                <div
                    className="absolute -bottom-[30%] -right-[15%] h-[75vh] w-[60vw] rounded-full opacity-30 blur-[140px] transition-[background-color] duration-1000 motion-safe:animate-[brand-drift_30s_ease-in-out_infinite_alternate-reverse]"
                    style={{ backgroundColor: brand ?? '#14b8a6' }}
                />
                <style>{'@keyframes brand-drift{from{transform:translate(0,0) scale(1)}to{transform:translate(8vw,6vh) scale(1.15)}}'}</style>
            </div>

            <main className="relative z-10 px-6 pb-10 pt-10 md:px-14 md:pt-14">
                <header className="mb-10 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <div className="flex items-center gap-5">
                        <BackButton />
                        <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[22%] bg-white/5 shadow-2xl shadow-black/50 ring-1 ring-white/10 md:h-24 md:w-24">
                            {provider && <Image src={getImageUrl(provider.logo_path, 'w154')} alt="" fill sizes="96px" className="object-cover" priority />}
                        </span>
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60">Streaming on</p>
                            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{provider?.provider_name ?? ' '}</h1>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <TypeSwitch value={type} onChange={setType} />
                        <Dropdown
                            label="Sort"
                            value={sort}
                            width={200}
                            onChange={(v) => setSort(v as Sort)}
                            options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))}
                            className="group/s flex h-11 w-40 items-center justify-between gap-2 rounded-full border border-white/15 bg-white/5 px-4 text-sm outline-none transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-teal-300"
                        >
                            <span className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full" style={{ background: brand ?? '#5eead4' }} />{SORTS[sort]}</span>
                            <ChevronDown className="h-4 w-4 text-white/60 transition group-aria-expanded/s:rotate-180" />
                        </Dropdown>
                    </div>
                </header>

                {/* Quick switch to another service */}
                {services.length > 0 && (
                    <nav aria-label="Other services" className="-mx-6 mb-10 flex gap-2.5 overflow-x-auto px-6 [scrollbar-width:none] md:-mx-14 md:px-14 [&::-webkit-scrollbar]:hidden">
                        {services.map((s) => {
                            const on = s.provider_id === id;
                            return (
                                <Link
                                    key={s.provider_id}
                                    href={`/provider/${s.provider_id}`}
                                    aria-current={on ? 'page' : undefined}
                                    className={`flex shrink-0 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 text-sm transition ${on ? 'bg-white text-black' : 'bg-white/5 text-white/70 ring-1 ring-white/10 hover:bg-white/10 hover:text-white'}`}
                                >
                                    <span className="relative h-7 w-7 overflow-hidden rounded-full">
                                        <Image src={getImageUrl(s.logo_path, 'w92')} alt="" fill sizes="28px" className="object-cover" />
                                    </span>
                                    {s.provider_name}
                                </Link>
                            );
                        })}
                    </nav>
                )}

                <PosterGrid
                    key={`${type}-${sort}-${id}`}
                    type={type}
                    params={params}
                    empty={`No ${type === 'movie' ? 'movies' : 'shows'} found on this service.`}
                />
            </main>

            <Footer />
            <BackToTop />
        </AmbientShell>
    );
}
