'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Clapperboard, LogIn, Pencil, Plus, Tv, UserPlus, X } from 'lucide-react';

import Footer from '@/components/Footer';
import { AmbientShell, BackToTop } from '@/components/home/Ambient';
import { PosterCard } from '@/components/home/Row';
import { getWatchlist, goToSignIn, removeFromWatchlist, setLocalWatchlist } from '@/lib/storage';
import type { MediaItem } from '@/lib/api/tmdb';

interface ServerItem { mediaId: number; mediaType: string; title: string; posterPath: string | null }
type Item = { id: number; media_type: 'movie' | 'tv'; title: string; poster_path: string | null };

const MIGRATED_KEY = 'riocut_watchlist_migrated';
const GRID = 'grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6';
const FILTERS = [['all', 'All'], ['movie', 'Movies'], ['tv', 'Shows']] as const;

async function loadList(): Promise<Item[]> {
    // Once per device: copy titles saved here before sign-in was required onto the account.
    if (!localStorage.getItem(MIGRATED_KEY)) {
        const local = getWatchlist();
        if (local.length) {
            await fetch('/api/watchlist/migrate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ items: local.map((i) => ({ mediaId: i.id, mediaType: i.media_type, title: i.title || i.name || '', posterPath: i.poster_path })) }),
            });
        }
        localStorage.setItem(MIGRATED_KEY, '1');
    }
    const res = await fetch('/api/watchlist');
    if (!res.ok) throw new Error(`My List failed: ${res.status}`);
    const { watchlist } = (await res.json()) as { watchlist: ServerItem[] };
    const items = watchlist
        .filter((w) => w.mediaType === 'movie' || w.mediaType === 'tv')
        .map((w) => ({ id: w.mediaId, media_type: w.mediaType as 'movie' | 'tv', title: w.title, poster_path: w.posterPath }));
    setLocalWatchlist(items); // keeps the save buttons on this device in step with the account
    return items;
}

/** Dashed folder with a round badge, for the empty and signed-out states. */
function EmptyState({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
    return (
        <div className="flex flex-col items-center py-16 text-center md:py-24">
            <div className="relative mb-10 h-36 w-52">
                <span className="absolute left-0 top-0 h-6 w-20 rounded-t-xl border border-b-0 border-dashed border-white/30" />
                <span className="absolute inset-x-0 bottom-0 top-5 grid place-items-center rounded-2xl rounded-tl-none border border-dashed border-white/30 bg-white/[0.03] backdrop-blur-sm">
                    <span className="grid h-12 w-12 place-items-center rounded-full border border-white/20 bg-white/10 text-white/80">{icon}</span>
                </span>
            </div>
            <h2 className="text-2xl font-semibold">{title}</h2>
            <p className="mt-2 max-w-md text-white/60">{text}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>
        </div>
    );
}

const PRIMARY = 'flex h-12 items-center gap-2 rounded-full bg-white px-6 font-semibold text-black transition hover:bg-white/85 active:scale-95';
const GHOST = 'flex h-12 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-6 font-semibold backdrop-blur-md transition hover:bg-white/20 active:scale-95';

export default function MyListPage() {
    const { data: session, status } = useSession();
    const userId = session?.user?.id;
    const queryClient = useQueryClient();
    const [filter, setFilter] = useState<'all' | 'movie' | 'tv'>('all');
    const [editing, setEditing] = useState(false);

    const { data: items = [], isLoading, isError, refetch } = useQuery({
        queryKey: ['my-list', userId],
        enabled: !!userId,
        queryFn: loadList,
    });

    const remove = (i: Item) => {
        removeFromWatchlist(i.id, i.media_type);
        queryClient.setQueryData<Item[]>(['my-list', userId], (old = []) => old.filter((o) => !(o.id === i.id && o.media_type === i.media_type)));
    };

    const shown = filter === 'all' ? items : items.filter((i) => i.media_type === filter);
    const loading = status === 'loading' || (!!userId && isLoading);

    return (
        <AmbientShell color="#0b2a26">
            <div aria-hidden className="pointer-events-none fixed inset-0 -z-[5] overflow-hidden">
                <div className="absolute -left-[15%] -top-[25%] h-[85vh] w-[70vw] rounded-full bg-teal-500 opacity-40 blur-[120px] motion-safe:animate-[list-drift_24s_ease-in-out_infinite_alternate]" />
                <div className="absolute -bottom-[30%] -right-[15%] h-[75vh] w-[60vw] rounded-full bg-emerald-600 opacity-25 blur-[140px] motion-safe:animate-[list-drift_30s_ease-in-out_infinite_alternate-reverse]" />
                <style>{'@keyframes list-drift{from{transform:translate(0,0) scale(1)}to{transform:translate(8vw,6vh) scale(1.15)}}'}</style>
            </div>

            <main className="relative z-10 min-h-[70vh] px-6 pb-10 pt-8 md:px-14 md:pt-12">
                <header className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-5xl font-bold tracking-tight md:text-6xl">My List</h1>
                        {items.length > 0 && <p className="mt-2 text-white/55">{items.length} saved {items.length === 1 ? 'title' : 'titles'}</p>}
                    </div>
                    {items.length > 0 && (
                        <div className="flex items-center gap-2">
                            <div className="flex rounded-full border border-white/10 bg-black/25 p-1 backdrop-blur-md">
                                {FILTERS.map(([value, label]) => (
                                    <button
                                        key={value}
                                        onClick={() => setFilter(value)}
                                        aria-pressed={filter === value}
                                        className={`h-9 rounded-full px-4 text-sm font-medium transition ${filter === value ? 'bg-white text-black' : 'text-white/70 hover:text-white'}`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            <button
                                onClick={() => setEditing((e) => !e)}
                                aria-pressed={editing}
                                aria-label={editing ? 'Done editing' : 'Edit My List'}
                                className={`grid h-11 place-items-center rounded-full text-sm font-medium transition ${editing ? 'bg-white px-4 text-black' : 'w-11 border border-white/10 bg-black/25 text-white/80 backdrop-blur-md hover:text-white'}`}
                            >
                                {editing ? 'Done' : <Pencil className="h-4 w-4" />}
                            </button>
                        </div>
                    )}
                </header>

                <section className="mt-10">
                    {loading ? (
                        <div className={GRID}>{Array.from({ length: 12 }, (_, i) => <div key={i} className="shimmer aspect-[2/3] rounded-2xl" />)}</div>
                    ) : !userId ? (
                        <EmptyState icon={<Bookmark className="h-5 w-5" />} title="Sign in to see your list" text="My List keeps the movies and shows you save on your account, so they're waiting on every device.">
                            <button onClick={goToSignIn} className={PRIMARY}><LogIn className="h-5 w-5" /> Sign in</button>
                            <Link href="/register" className={GHOST}><UserPlus className="h-5 w-5" /> Create account</Link>
                        </EmptyState>
                    ) : isError ? (
                        <EmptyState icon={<Bookmark className="h-5 w-5" />} title="Couldn't load your list" text="Something went wrong on our side. Try again in a moment.">
                            <button onClick={() => refetch()} className={PRIMARY}>Try again</button>
                        </EmptyState>
                    ) : items.length === 0 ? (
                        <EmptyState icon={<Plus className="h-5 w-5" />} title="Start your list" text="Tap + on any movie or show to save it here for later.">
                            <Link href="/movies" className={PRIMARY}><Clapperboard className="h-5 w-5" /> Browse movies</Link>
                            <Link href="/tv" className={GHOST}><Tv className="h-5 w-5" /> Browse shows</Link>
                        </EmptyState>
                    ) : (
                        <div className={GRID}>
                            {shown.map((i) => (
                                <div key={`${i.media_type}-${i.id}`} className={`relative ${editing ? 'motion-safe:animate-[cw-wiggle_0.3s_ease-in-out_infinite_alternate]' : ''}`}>
                                    <div className={editing ? 'pointer-events-none' : ''}>
                                        <PosterCard item={i as unknown as MediaItem} type={i.media_type} className="w-full" />
                                    </div>
                                    {editing && (
                                        <button
                                            onClick={() => remove(i)}
                                            aria-label={`Remove ${i.title} from My List`}
                                            className="absolute -right-2 -top-2 z-20 grid h-8 w-8 place-items-center rounded-full bg-white text-black shadow-lg transition hover:scale-110"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    )}
                                </div>
                            ))}
                            <style>{'@keyframes cw-wiggle{from{transform:rotate(-0.6deg)}to{transform:rotate(0.6deg)}}'}</style>
                        </div>
                    )}
                </section>
            </main>
            <Footer />
            <BackToTop />
        </AmbientShell>
    );
}
