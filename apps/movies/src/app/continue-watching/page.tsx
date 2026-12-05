'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Footer from '@/components/Footer';
import { Loader2, History, Play, X } from 'lucide-react';

interface CWItem {
    id: string;
    mediaId: number;
    mediaType: 'movie' | 'tv';
    title: string;
    posterPath: string | null;
    progress: number;
    season: number | null;
    episode: number | null;
    updatedAt: string;
}

export default function ContinueWatchingPage() {
    const [items, setItems] = useState<CWItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [removing, setRemoving] = useState<string | null>(null);

    const load = async () => {
        try {
            const res = await fetch('/api/continue-watching', { cache: 'no-store' });
            if (res.status === 401) {
                window.location.href = '/login?callbackUrl=/continue-watching';
                return;
            }
            const data = await res.json();
            if (!res.ok) {
                setError(data.error ?? 'Failed to load');
            } else {
                setItems(data.continueWatching ?? []);
            }
        } catch {
            setError('Network error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const remove = async (item: CWItem) => {
        setRemoving(item.id);
        try {
            const res = await fetch(
                `/api/continue-watching?mediaId=${item.mediaId}&mediaType=${item.mediaType}`,
                { method: 'DELETE' },
            );
            if (res.ok) {
                setItems((curr) => curr.filter((x) => x.id !== item.id));
            }
        } finally {
            setRemoving(null);
        }
    };

    return (
        <div className="relative min-h-screen text-white">
            <main className="relative z-10 min-h-[70vh] px-6 pb-10 pt-8 md:px-14 md:pt-12">
                <h1 className="text-5xl font-bold tracking-tight md:text-6xl">Continue Watching</h1>
                {items.length > 0 && <p className="mt-2 text-white/55">Pick up where you left off.</p>}

                <section className="mt-10">
                    {loading ? (
                        <div className={GRID}>{Array.from({ length: 6 }, (_, i) => <div key={i} className="shimmer aspect-[2/3] rounded-2xl" />)}</div>
                    ) : error ? (
                        <p className="rounded-2xl border border-rose-400/20 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</p>
                    ) : items.length === 0 ? (
                        <div className="flex flex-col items-center py-16 text-center md:py-24">
                            <span className="grid h-16 w-16 place-items-center rounded-full border border-white/15 bg-white/[0.06]"><History className="h-7 w-7 text-white/70" /></span>
                            <h2 className="mt-6 text-2xl font-semibold">Nothing to resume</h2>
                            <p className="mt-2 max-w-md text-white/60">Start a movie or an episode and it&apos;ll wait for you here.</p>
                            <div className="mt-8 flex flex-wrap justify-center gap-3">
                                <Link href="/movies" className="flex h-12 items-center rounded-full bg-white px-6 font-semibold text-black transition hover:bg-white/85 active:scale-95">Browse movies</Link>
                                <Link href="/tv" className="flex h-12 items-center rounded-full border border-white/15 bg-white/10 px-6 font-semibold backdrop-blur-md transition hover:bg-white/20 active:scale-95">Browse shows</Link>
                            </div>
                        </div>
                    ) : (
                        <div className={GRID}>
                            {items.map((item) => (
                                <CWCard key={item.id} item={item} onRemove={remove} removing={removing === item.id} />
                            ))}
                        </div>
                    )}
                </section>
            </main>
            <Footer />
        </div>
    );
}

const GRID = 'grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6';

function CWCard({
    item,
    onRemove,
    removing,
}: {
    item: CWItem;
    onRemove: (i: CWItem) => void;
    removing: boolean;
}) {
    const href =
        item.mediaType === 'tv' && item.season && item.episode
            ? `/tv/${item.mediaId}/season/${item.season}/episode/${item.episode}`
            : `/${item.mediaType}/${item.mediaId}`;
    const pct = Math.max(0, Math.min(100, item.progress ?? 0));
    const poster = item.posterPath
        ? `https://image.tmdb.org/t/p/w342${item.posterPath}`
        : '/placeholder-movie.jpg';

    return (
        <div className="group relative">
            <Link href={href} className="block">
                <div className="relative aspect-[2/3] overflow-hidden rounded-2xl bg-white/[0.05] ring-1 ring-white/10 transition duration-300 group-hover:-translate-y-1 group-hover:ring-white/30 group-hover:shadow-[0_20px_40px_-12px_rgba(0,0,0,0.8)]">
                    <Image src={poster} alt={item.title} fill sizes="(max-width: 768px) 50vw, 16vw" className="object-cover" />
                    <div className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                        <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-black"><Play className="ml-0.5 h-5 w-5 fill-current" /></span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20"><div className="h-full bg-teal-300" style={{ width: `${pct}%` }} /></div>
                </div>
                <p className="mt-3 truncate text-sm font-medium">{item.title}</p>
                <p className="text-xs text-white/45">
                    {item.mediaType === 'tv' ? `S${item.season ?? '?'} · E${item.episode ?? '?'}` : 'Movie'} · {Math.round(pct)}% watched
                </p>
            </Link>
            <button
                onClick={() => onRemove(item)}
                disabled={removing}
                aria-label="Remove from Continue Watching"
                className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white/80 opacity-0 backdrop-blur transition hover:bg-black/80 hover:text-white focus-visible:opacity-100 group-hover:opacity-100 disabled:opacity-50"
            >
                {removing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
            </button>
        </div>
    );
}
