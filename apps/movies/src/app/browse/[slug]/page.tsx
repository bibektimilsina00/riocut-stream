'use client';

import { useCallback, useState } from 'react';
import { notFound, useParams } from 'next/navigation';
import { Film, Tv } from 'lucide-react';

import Footer from '@/components/Footer';
import BackButton from '@/components/BackButton';
import { AmbientShell, BackToTop } from '@/components/home/Ambient';
import { useDominantColor } from '@/components/home/Hero';
import PosterGrid from '@/components/home/PosterGrid';
import { COLLECTIONS } from '@/components/home/collections';
import type { MediaItem } from '@/lib/api/tmdb';

/** Full page for one of the home rows: big title, page tinted from the top title, endless grid. */
export default function CollectionPage() {
    const slug = useParams<{ slug: string }>()?.slug ?? '';
    const c = COLLECTIONS[slug];
    const [backdrop, setBackdrop] = useState<string | null>(null);
    const color = useDominantColor(backdrop);
    const onFirstItems = useCallback((items: MediaItem[]) => setBackdrop(items.find((m) => m.backdrop_path)?.backdrop_path ?? null), []);

    if (!c) notFound();
    const Icon = c.type === 'movie' ? Film : Tv;

    return (
        <AmbientShell color={color}>
            {/* Soft glow in the page colour behind the title */}
            <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 top-0 -z-[1] h-[60vh] opacity-70 transition-[background] duration-1000"
                style={{ background: `radial-gradient(ellipse 65% 60% at 15% 0%, ${color ?? 'transparent'}, transparent 70%)` }}
            />
            <main className="relative z-10 px-6 pb-10 pt-8 md:px-14 md:pt-12">
                <header className="mb-10 flex items-center gap-5">
                    <BackButton />
                    <div>
                        <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-white/55">
                            <Icon className="h-3.5 w-3.5" /> {c.type === 'movie' ? 'Movies' : 'Series'}
                        </p>
                        <h1 className="text-4xl font-bold tracking-tight md:text-6xl">{c.title}</h1>
                    </div>
                </header>
                <PosterGrid type={c.type} path={c.path} params={c.params} onFirstItems={onFirstItems} empty="Nothing here right now." />
            </main>
            <Footer />
            <BackToTop />
        </AmbientShell>
    );
}
