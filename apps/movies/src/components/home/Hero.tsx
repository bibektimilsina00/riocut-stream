'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Info, Play, Plus, Check, Sparkles } from 'lucide-react';
import { getImageUrl } from '@/lib/api/tmdb';
import type { MediaItem } from '@/lib/api/tmdb';
import { useToggleWatchlist, useWatchlistStatus } from '@/lib/hooks/useWatchlist';
import { tmdb, mediaType, titleOf, yearOf, genreName } from './tmdb';

const SLIDE_MS = 8000;

/** Average colour of a small TMDB backdrop. TMDB serves images with CORS `*`, so canvas can read them. */
export function useDominantColor(path: string | null | undefined) {
    const [color, setColor] = useState<string | null>(null);
    useEffect(() => {
        if (!path) return;
        const img = new window.Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            const c = document.createElement('canvas');
            c.width = 16; c.height = 9;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            if (!ctx) return;
            ctx.drawImage(img, 0, 0, 16, 9);
            const d = ctx.getImageData(0, 0, 16, 9).data;
            let r = 0, g = 0, b = 0, n = 0;
            for (let i = 0; i < d.length; i += 4) {
                // Skip near-black and near-white pixels so letterboxing and skies don't wash the colour out.
                const sum = d[i] + d[i + 1] + d[i + 2];
                if (sum < 60 || sum > 700) continue;
                r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
            }
            if (!n) return;
            // Keep the hue, push saturation up and pin lightness low so white text stays readable.
            r /= n * 255; g /= n * 255; b /= n * 255;
            const max = Math.max(r, g, b), min = Math.min(r, g, b), d0 = max - min;
            const h = d0 === 0 ? 0 : max === r ? ((g - b) / d0) % 6 : max === g ? (b - r) / d0 + 2 : (r - g) / d0 + 4;
            const s = max === 0 ? 0 : d0 / max;
            setColor(`hsl(${Math.round(h * 60 + 360) % 360} ${Math.round(Math.min(0.55, s * 0.9 + 0.12) * 100)}% 20%)`);
        };
        img.src = getImageUrl(path, 'w300');
    }, [path]);
    return color;
}

function useLogo(item: MediaItem | undefined) {
    return useQuery({
        queryKey: ['hero-logo', item?.id],
        enabled: !!item,
        staleTime: Infinity,
        queryFn: async () => {
            const r = await tmdb<{ logos: { file_path: string; iso_639_1: string | null }[] }>(
                `${mediaType(item!)}/${item!.id}/images`,
                { include_image_language: 'en,null' },
            );
            return (r.logos.find((l) => l.iso_639_1 === 'en') ?? r.logos[0])?.file_path ?? null;
        },
    });
}

function WatchlistButton({ item }: { item: MediaItem }) {
    const type = mediaType(item);
    const { data: saved = false } = useWatchlistStatus(item.id, type);
    const toggle = useToggleWatchlist();
    return (
        <button
            onClick={() => toggle.mutate({ item, type, isInWatchlist: saved })}
            aria-label={saved ? 'Remove from My List' : 'Add to My List'}
            className="grid h-full w-14 place-items-center text-white transition hover:bg-white/10"
        >
            {saved ? <Check className="h-6 w-6" /> : <Plus className="h-6 w-6" />}
        </button>
    );
}

function Slide({ item, active }: { item: MediaItem; active: boolean }) {
    const { data: logo } = useLogo(item);
    const type = mediaType(item);
    const genre = genreName(item.genre_ids?.[0]);
    return (
        <div
            className={`absolute inset-0 transition-opacity duration-1000 ${active ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
            aria-hidden={!active}
        >
            <Image
                src={getImageUrl(item.backdrop_path, 'original')}
                alt=""
                fill
                priority={active}
                sizes="100vw"
                className="object-cover"
            />
            {/* Fade the picture into the page colour at the bottom and behind the text on the left. */}
            <div className="absolute inset-0 bg-gradient-to-t from-[var(--ambient)] via-transparent to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/10 to-transparent" />

            <div className="absolute inset-x-0 bottom-[17vh] px-6 md:px-14">
                <div className="mx-auto max-w-xl text-center md:mx-0 md:text-left">
                    {logo ? (
                        <Image
                            src={getImageUrl(logo, 'w500')}
                            alt={titleOf(item)}
                            width={500}
                            height={200}
                            className="mx-auto mb-6 h-auto max-h-28 w-auto max-w-[80%] object-contain drop-shadow-2xl md:mx-0 md:max-h-44 md:object-left"
                        />
                    ) : (
                        <h1 className="mb-6 text-4xl font-bold text-white drop-shadow-2xl md:text-6xl">{titleOf(item)}</h1>
                    )}

                    <div className="mb-4 flex items-center justify-center gap-3 text-sm text-white/90 md:justify-start md:text-base">
                        {yearOf(item) && (
                            <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" />{yearOf(item)}</span>
                        )}
                        {genre && <span className="text-white/50">·</span>}
                        {genre && <span className="flex items-center gap-1.5"><Sparkles className="h-4 w-4" />{genre}</span>}
                    </div>

                    <p className="mb-7 line-clamp-2 text-base md:line-clamp-3 font-medium leading-relaxed text-white/95 drop-shadow md:text-lg">
                        {item.overview}
                    </p>

                    <div className="flex items-center justify-center gap-3 md:justify-start">
                        <Link
                            href={`/${type}/${item.id}/watch`}
                            className="flex h-14 items-center gap-2 rounded-full bg-white px-8 text-lg font-semibold text-black transition hover:bg-white/85"
                        >
                            <Play className="h-5 w-5 fill-black" /> Play
                        </Link>
                        <div className="flex h-14 items-center overflow-hidden rounded-full border border-white/15 bg-white/10 backdrop-blur-md">
                            <WatchlistButton item={item} />
                            <span className="h-6 w-px bg-white/25" />
                            <Link
                                href={`/${type}/${item.id}`}
                                aria-label="More info"
                                className="grid h-full w-14 place-items-center text-white transition hover:bg-white/10"
                            >
                                <Info className="h-6 w-6" />
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

/** Rotating full-screen hero. Reports the active slide's colour so the page background can follow it. */
export default function Hero({ items, onColor }: { items: MediaItem[]; onColor: (c: string) => void }) {
    const [index, setIndex] = useState(0);
    const [paused, setPaused] = useState(false);
    const color = useDominantColor(items[index]?.backdrop_path);

    useEffect(() => { if (color) onColor(color); }, [color, onColor]);

    useEffect(() => {
        if (paused || items.length < 2) return;
        const t = window.setTimeout(() => setIndex((i) => (i + 1) % items.length), SLIDE_MS);
        return () => window.clearTimeout(t);
    }, [index, paused, items.length]);

    if (!items.length) return <section className="h-[92vh]" />;

    return (
        <section
            className="relative h-[92vh] min-h-[560px] w-full overflow-hidden [mask-image:linear-gradient(to_bottom,black_80%,transparent)]"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
        >
            {items.map((item, i) => (
                <Slide key={item.id} item={item} active={i === index} />
            ))}

            <div className="absolute bottom-[10vh] left-1/2 flex -translate-x-1/2 items-center gap-2 md:bottom-[19vh] md:left-auto md:right-14 md:translate-x-0">
                {items.map((item, i) => (
                    <button
                        key={item.id}
                        onClick={() => setIndex(i)}
                        aria-label={`Show ${titleOf(item)}`}
                        className={`relative h-2 overflow-hidden rounded-full transition-all duration-300 ${i === index ? 'w-12 bg-white/30' : 'w-2 bg-white/60 hover:bg-white'}`}
                    >
                        {i === index && (
                            <span
                                key={`${index}-${paused}`}
                                className="absolute inset-y-0 left-0 rounded-full bg-white"
                                style={{ animation: paused ? undefined : `hero-progress ${SLIDE_MS}ms linear forwards`, width: paused ? '100%' : undefined }}
                            />
                        )}
                    </button>
                ))}
            </div>
            <style>{'@keyframes hero-progress{from{width:0}to{width:100%}}'}</style>
        </section>
    );
}
