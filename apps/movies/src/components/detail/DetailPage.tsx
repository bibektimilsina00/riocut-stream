'use client';

import { trackEvent } from '@riocut/analytics/tracker';
import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useQuery } from '@tanstack/react-query';
import { Check, Clapperboard, Play, Plus, Share2, Star, Users, X } from 'lucide-react';

import Footer from '@/components/Footer';
import Breadcrumb from '@/components/Breadcrumb';
import { AmbientShell, BackToTop } from '@/components/home/Ambient';
import { useDominantColor } from '@/components/home/Hero';
import { Row } from '@/components/home/Row';
import { tmdb } from '@/components/home/tmdb';
import { getImageUrl } from '@/lib/api/tmdb';
import type { MediaItem } from '@/lib/api/tmdb';
import { addToHistory, addToWatchlist, isInWatchlist, removeFromWatchlist } from '@/lib/storage';
import { getMovieEmbedUrl, getTVEmbedUrl } from '@/lib/videoSources';
import WatchTogetherModal from '@riocut/realtime/components/WatchTogetherModal';

type Type = 'movie' | 'tv';
interface Video { key: string; name: string; site: string; type: string; official?: boolean }
interface Person { id: number; name: string; character?: string; job?: string; profile_path: string | null }
interface Company { id: number; name: string; logo_path: string | null }
interface Details {
    id: number;
    title?: string; name?: string;
    overview: string;
    backdrop_path: string | null; poster_path: string | null;
    vote_average: number;
    genres: { id: number; name: string }[];
    release_date?: string; first_air_date?: string;
    runtime?: number; episode_run_time?: number[];
    number_of_seasons?: number; number_of_episodes?: number;
    status?: string; budget?: number; revenue?: number;
    spoken_languages?: { english_name: string }[];
    production_companies?: Company[]; networks?: Company[];
    created_by?: Person[];
    credits?: { cast: Person[]; crew: Person[] };
    videos?: { results: Video[] };
    recommendations?: { results: MediaItem[] };
    similar?: { results: MediaItem[] };
    images?: { logos: { file_path: string; iso_639_1: string | null }[] };
    release_dates?: { results: { iso_3166_1: string; release_dates: { certification: string }[] }[] };
    content_ratings?: { results: { iso_3166_1: string; rating: string }[] };
}

const fmtRuntime = (m?: number) => (m ? `${Math.floor(m / 60) ? `${Math.floor(m / 60)}h ` : ''}${m % 60}m` : null);
const fmtDate = (d?: string) => (d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null);
const money = (n?: number) => (n ? `$${n.toLocaleString('en-US')}` : null);

function certification(d: Details, type: Type) {
    if (type === 'movie') {
        const us = d.release_dates?.results.find((r) => r.iso_3166_1 === 'US');
        return us?.release_dates.find((r) => r.certification)?.certification ?? null;
    }
    return d.content_ratings?.results.find((r) => r.iso_3166_1 === 'US')?.rating ?? null;
}

const ROUND = 'grid h-14 w-14 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 active:scale-90';

function TrailerModal({ video, onClose }: { video: Video; onClose: () => void }) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);
    return (
        <div role="dialog" aria-modal aria-label={video.name} onClick={onClose} className="fixed inset-0 z-[70] grid animate-[detail-in_0.2s_ease-out] place-items-center bg-black/80 p-4 backdrop-blur-md">
            <div onClick={(e) => e.stopPropagation()} className="relative aspect-video w-full max-w-5xl overflow-hidden rounded-3xl bg-black shadow-2xl">
                <iframe
                    src={`https://www.youtube-nocookie.com/embed/${video.key}?autoplay=1&rel=0`}
                    title={video.name}
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    className="h-full w-full"
                />
            </div>
            <button onClick={onClose} aria-label="Close trailer" className="absolute right-5 top-5 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/20">
                <X className="h-5 w-5" />
            </button>
        </div>
    );
}

/** Movie and show detail page: full backdrop hero, info panel, cast, trailers, recommendations. */
export default function DetailPage({ type, id }: { type: Type; id: number }) {
    const router = useRouter();
    const { status } = useSession();
    const [saved, setSaved] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [trailer, setTrailer] = useState<Video | null>(null);
    const [together, setTogether] = useState(false);

    const { data: d, isLoading, isError, refetch } = useQuery({
        queryKey: ['detail', type, id],
        enabled: !!id,
        staleTime: 60 * 60_000,
        queryFn: () => tmdb<Details>(`${type}/${id}`, {
            append_to_response: `credits,videos,recommendations,similar,images,${type === 'movie' ? 'release_dates' : 'content_ratings'}`,
            include_image_language: 'en,null',
        }),
    });

    const watchHref = `/${type}/${id}/watch`;
    useEffect(() => { router.prefetch(watchHref); }, [router, watchHref]);
    useEffect(() => {
        if (!d) return;
        setSaved(isInWatchlist(d.id, type));
        addToHistory(d as unknown as MediaItem, type);
    }, [d, type]);

    const color = useDominantColor(d?.backdrop_path);
    const title = d?.title ?? d?.name ?? '';
    const logo = d?.images?.logos.find((l) => l.iso_639_1 === 'en')?.file_path ?? d?.images?.logos[0]?.file_path;
    const videos = useMemo(() => (d?.videos?.results ?? [])
        .filter((v) => v.site === 'YouTube' && ['Trailer', 'Teaser', 'Clip', 'Featurette'].includes(v.type))
        .sort((a, b) => Number(b.type === 'Trailer') - Number(a.type === 'Trailer') || Number(!!b.official) - Number(!!a.official))
        .slice(0, 10), [d]);
    const recs = (d?.recommendations?.results.length ? d.recommendations.results : d?.similar?.results ?? []).filter((m) => m.poster_path);

    if (isLoading || !id) {
        return <div className="-mt-[88px] h-[92vh] shimmer" />;
    }
    if (isError || !d) {
        return (
            <div className="grid min-h-[70vh] place-items-center px-6 text-center">
                <div>
                    <h1 className="text-2xl font-semibold">We couldn&apos;t load this {type === 'movie' ? 'movie' : 'show'}</h1>
                    <p className="mt-2 text-white/60">Check your connection and try again.</p>
                    <button onClick={() => refetch()} className="mt-6 h-12 rounded-full bg-white px-6 font-semibold text-black">Try again</button>
                </div>
            </div>
        );
    }

    const runtime = type === 'movie' ? d.runtime : d.episode_run_time?.[0];
    const year = (d.release_date ?? d.first_air_date)?.slice(0, 4);
    const cert = certification(d, type);
    const people = type === 'movie'
        ? d.credits?.crew.filter((c) => c.job === 'Director') ?? []
        : d.created_by ?? [];
    const peopleLabel = type === 'movie' ? (people.length > 1 ? 'Directors' : 'Director') : 'Created by';
    const endsAt = runtime ? new Date(Date.now() + runtime * 60_000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : null;
    const info: [string, string | null][] = type === 'movie'
        ? [
            ['Runtime', runtime ? `${fmtRuntime(runtime)} · Ends ${endsAt}` : null],
            ['Language', d.spoken_languages?.[0]?.english_name ?? null],
            ['Release Date', fmtDate(d.release_date)],
            ['Budget', money(d.budget)],
            ['Revenue', money(d.revenue)],
        ]
        : [
            ['Seasons', d.number_of_seasons ? `${d.number_of_seasons} · ${d.number_of_episodes} episodes` : null],
            ['Episode', fmtRuntime(runtime)],
            ['Language', d.spoken_languages?.[0]?.english_name ?? null],
            ['First Aired', fmtDate(d.first_air_date)],
            ['Status', d.status ?? null],
        ];
    const companies = (type === 'tv' ? [...(d.networks ?? []), ...(d.production_companies ?? [])] : d.production_companies ?? [])
        .filter((c) => c.logo_path).slice(0, 4);
    const cast = (d.credits?.cast ?? []).slice(0, 20);

    const toggleSaved = async () => {
        if (saved) { removeFromWatchlist(d.id, type); setSaved(false); }
        else if (await addToWatchlist(d as unknown as MediaItem, type)) setSaved(true);
    };
    const openTrailer = (v: Video) => { setTrailer(v); trackEvent('trailer', { type, tmdbId: d.id, title }); };
    const share = async () => {
        trackEvent('share', { type, tmdbId: d.id, title });
        if (navigator.share) await navigator.share({ title, url: location.href }).catch(() => {});
        else await navigator.clipboard?.writeText(location.href);
    };

    return (
        <AmbientShell color={color}>
            {/* JSON-LD breadcrumbs for search engines; nothing visible */}
            <div className="hidden"><Breadcrumb items={[{ name: type === 'movie' ? 'Movies' : 'Shows', url: type === 'movie' ? '/movies' : '/tv' }, { name: title, url: `/${type}/${d.id}` }]} /></div>

            <section className="relative -mt-[88px] min-h-[100svh] w-full overflow-hidden [mask-image:linear-gradient(to_bottom,black_85%,transparent)]">
                {d.backdrop_path && (
                    <Image src={getImageUrl(d.backdrop_path, 'original')} alt="" fill priority sizes="100vw" className="object-cover object-top" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[var(--ambient)] via-[var(--ambient)]/40 to-transparent" />
                <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/20 to-transparent" />

                <div className="relative flex min-h-[100svh] flex-col justify-end gap-8 px-6 pb-16 pt-32 md:px-14 lg:flex-row lg:items-end lg:justify-between">
                    <div className="mx-auto w-full max-w-2xl animate-[detail-in_0.6s_ease-out] text-center lg:mx-0 lg:text-left">
                        {logo ? (
                            <Image src={getImageUrl(logo, 'w500')} alt={title} width={500} height={200} priority className="mx-auto mb-5 h-auto max-h-32 w-auto max-w-[85%] object-contain drop-shadow-2xl md:max-h-44 lg:mx-0 lg:object-left" />
                        ) : (
                            <h1 className="mb-5 text-4xl font-bold drop-shadow-2xl md:text-6xl">{title}</h1>
                        )}
                        {logo && <h1 className="sr-only">{title}</h1>}

                        <p className="mb-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-lg text-white/90 lg:justify-start">
                            {d.genres.slice(0, 3).map((g, i) => (
                                <span key={g.id} className="flex items-center gap-3">{i > 0 && <span className="h-1 w-1 rounded-full bg-white/50" />}{g.name}</span>
                            ))}
                        </p>

                        <div className="mb-6 flex items-center justify-center gap-3 lg:justify-start">
                            <button onClick={() => router.push(watchHref)} className="flex h-14 items-center gap-2 rounded-full bg-white px-8 text-lg font-semibold text-black transition hover:bg-white/85 active:scale-95">
                                <Play className="h-5 w-5 fill-black" /> Play
                            </button>
                            <button onClick={toggleSaved} aria-label={saved ? 'Remove from My List' : 'Add to My List'} title={saved ? 'In My List' : 'Add to My List'} className={ROUND}>
                                {saved ? <Check className="h-6 w-6" /> : <Plus className="h-6 w-6" />}
                            </button>
                            {videos[0] && (
                                <button onClick={() => openTrailer(videos[0])} aria-label="Watch trailer" title="Watch trailer" className={ROUND}><Clapperboard className="h-5 w-5" /></button>
                            )}
                            <button onClick={() => (status === 'authenticated' ? setTogether(true) : router.push(`/login?callbackUrl=${encodeURIComponent(location.pathname)}`))} aria-label="Watch together" title="Watch together" className={ROUND}>
                                <Users className="h-5 w-5" />
                            </button>
                            <button onClick={share} aria-label="Share" title="Share" className={`${ROUND} hidden sm:grid`}><Share2 className="h-5 w-5" /></button>
                        </div>

                        <div className="mb-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-lg text-white/90 lg:justify-start">
                            {year && <span>{year}</span>}
                            {type === 'movie' ? runtime && <span>{fmtRuntime(runtime)}</span> : d.number_of_seasons && <span>{d.number_of_seasons} Season{d.number_of_seasons > 1 ? 's' : ''}</span>}
                            {cert && <span className="rounded-md border border-white/40 px-2 py-0.5 text-sm font-semibold">{cert}</span>}
                            {d.vote_average > 0 && <span className="flex items-center gap-1.5"><Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />{d.vote_average.toFixed(1)}</span>}
                        </div>
                        {people.length > 0 && (
                            <p className="mb-5 text-white/55">{peopleLabel}: <span className="text-white/90">{people.slice(0, 2).map((p) => p.name).join(', ')}</span></p>
                        )}
                        {d.overview && (
                            <div className="text-lg leading-relaxed text-white/85">
                                <p className={expanded ? '' : 'line-clamp-3'}>{d.overview}</p>
                                {d.overview.length > 220 && (
                                    <button onClick={() => setExpanded((e) => !e)} className="mt-2 text-base font-medium text-white/55 transition hover:text-white">
                                        {expanded ? 'Show less' : 'Read more'}
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Info panel */}
                    <aside className="mx-auto w-full max-w-sm shrink-0 animate-[detail-in_0.8s_ease-out] lg:mx-0">
                        <dl className="divide-y divide-white/10 overflow-hidden rounded-3xl border border-white/10 bg-black/30 backdrop-blur-xl">
                            {info.filter(([, v]) => v).map(([k, v]) => (
                                <div key={k} className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm">
                                    <dt className="text-white/50">{k}</dt>
                                    <dd className="text-right font-medium">{v}</dd>
                                </div>
                            ))}
                        </dl>
                        {companies.length > 0 && (
                            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                                {companies.map((c) => (
                                    <Image key={c.id} src={getImageUrl(c.logo_path, 'w185')} alt={c.name} title={c.name} width={110} height={40} className="h-9 w-auto max-w-[120px] rounded-lg bg-white/85 object-contain px-2.5 py-1.5" />
                                ))}
                            </div>
                        )}
                    </aside>
                </div>
            </section>

            <main className="relative z-10 space-y-14 pb-6">
                {cast.length > 0 && (
                    <section>
                        <h2 className="mb-6 px-6 text-xl font-semibold md:px-14 md:text-2xl">Cast</h2>
                        <div className="flex snap-x gap-6 overflow-x-auto scroll-px-6 px-6 pb-2 [scrollbar-width:none] md:scroll-px-14 md:px-14 [&::-webkit-scrollbar]:hidden">
                            {cast.map((p) => (
                                <div key={p.id} className="w-28 shrink-0 snap-start text-center md:w-36">
                                    <div className="relative mx-auto mb-3 aspect-square w-full overflow-hidden rounded-full bg-white/10 ring-1 ring-white/10">
                                        {p.profile_path
                                            ? <Image src={getImageUrl(p.profile_path, 'w185')} alt={p.name} fill sizes="144px" className="object-cover" />
                                            : <span className="grid h-full place-items-center text-2xl font-semibold text-white/40">{p.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>}
                                    </div>
                                    <p className="truncate font-medium">{p.name}</p>
                                    {p.character && <p className="truncate text-sm text-white/55">{p.character}</p>}
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {videos.length > 0 && (
                    <section>
                        <h2 className="mb-6 px-6 text-xl font-semibold md:px-14 md:text-2xl">Trailers</h2>
                        <div className="flex snap-x gap-5 overflow-x-auto scroll-px-6 px-6 pb-2 [scrollbar-width:none] md:scroll-px-14 md:px-14 [&::-webkit-scrollbar]:hidden">
                            {videos.map((v) => (
                                <button key={v.key} onClick={() => openTrailer(v)} className="group/tr relative aspect-video w-[78vw] shrink-0 snap-start overflow-hidden rounded-2xl bg-white/5 text-left shadow-xl shadow-black/40 sm:w-[46vw] md:w-[32vw] lg:w-[22vw]">
                                    {/* eslint-disable-next-line @next/next/no-img-element -- YouTube thumbnails, not worth an image-host entry */}
                                    <img src={`https://i.ytimg.com/vi/${v.key}/hqdefault.jpg`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover/tr:scale-105" />
                                    <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
                                    <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 scale-90 place-items-center rounded-full bg-white/90 opacity-0 transition group-hover/tr:scale-100 group-hover/tr:opacity-100">
                                        <Play className="ml-0.5 h-6 w-6 fill-black text-black" />
                                    </span>
                                    <span className="absolute inset-x-4 bottom-3">
                                        <span className="block truncate font-semibold">{v.name}</span>
                                        <span className="block text-sm text-white/60">{v.type}</span>
                                    </span>
                                </button>
                            ))}
                        </div>
                    </section>
                )}

                {recs.length > 0 && <Row title="You Might Also Like" type={type} items={recs} />}
            </main>

            <Footer />
            <BackToTop />
            {trailer && <TrailerModal video={trailer} onClose={() => setTrailer(null)} />}
            {together && (
                <WatchTogetherModal
                    isOpen={together}
                    onClose={() => setTogether(false)}
                    movieTitle={type === 'tv' ? `${title} - S1E1` : title}
                    movieId={d.id}
                    embedUrl={type === 'movie' ? getMovieEmbedUrl(d.id) : getTVEmbedUrl(d.id, 1, 1)}
                    type={type}
                />
            )}
            <style>{'@keyframes detail-in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}'}</style>
        </AmbientShell>
    );
}
