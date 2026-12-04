'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

import Footer from '@/components/Footer';
import HomePageSEO from '@/components/HomePageSEO';
import FAQSchema from '@/components/FAQSchema';
import Hero from '@/components/home/Hero';
import { AmbientShell, BackToTop } from '@/components/home/Ambient';
import { ContinueRow, Row, ServiceStrip, useStreamingServices, type ContinueItem, type StreamingService } from '@/components/home/Row';
import Dropdown from '@/components/home/Dropdown';
import PickAssistant from '@/components/home/PickAssistant';
import MoodStrip from '@/components/home/MoodStrip';
import AdblockNotice from '@/components/home/AdblockNotice';
import Image from 'next/image';
import { getImageUrl } from '@/lib/api/tmdb';
import { tmdb } from '@/components/home/tmdb';
import { COLLECTIONS } from '@/components/home/collections';
import { getContinueWatching, removeFromContinueWatching } from '@/lib/storage';
import type { MediaItem } from '@/lib/api/tmdb';

/** "Movies on [Netflix ▾]" — the service name opens a dropdown of services with their logos. */
function ServiceTitle({ prefix, services, value, onChange }: {
    prefix: string;
    services: StreamingService[];
    value: number;
    onChange: (id: number) => void;
}) {
    const name = services.find((s) => s.provider_id === value)?.provider_name ?? '…';
    return (
        <span className="flex items-center gap-2">
            {prefix}
            <Dropdown
                label={`${prefix} service`}
                value={String(value)}
                onChange={(v) => onChange(Number(v))}
                options={services.map((s) => ({
                    value: String(s.provider_id),
                    label: s.provider_name,
                    icon: <Image src={getImageUrl(s.logo_path, 'w92')} alt="" width={36} height={36} className="h-full w-full object-cover" />,
                }))}
                className="group/st flex items-center gap-1 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-teal-300"
            >
                <span className="underline decoration-2 underline-offset-[6px] transition group-hover/st:decoration-teal-300">{name}</span>
                <ChevronDown className="h-5 w-5 text-white/70 transition group-aria-expanded/st:rotate-180" />
            </Dropdown>
        </span>
    );
}

function CollectionRow({ slug }: { slug: string }) {
    const c = COLLECTIONS[slug];
    return <Row title={c.title} href={`/browse/${slug}`} type={c.type} path={c.path} params={c.params} />;
}

export default function HomePage() {
    const [ambient, setAmbient] = useState<string | null>(null);
    const [continueWatching, setContinueWatching] = useState<ContinueItem[]>([]);
    const [movieService, setMovieService] = useState(8);
    const [tvService, setTvService] = useState(8);
    const [assistant, setAssistant] = useState(false);
    const [mood, setMood] = useState<number | null>(null);

    useEffect(() => setContinueWatching(getContinueWatching() as unknown as ContinueItem[]), []);
    const removeContinue = (i: ContinueItem) => {
        removeFromContinueWatching(i.id, i.media_type);
        setContinueWatching((list) => list.filter((x) => !(x.id === i.id && x.media_type === i.media_type)));
    };

    const { data: trending = [] } = useQuery({
        queryKey: ['home-trending-all'],
        staleTime: 10 * 60_000,
        queryFn: () => tmdb<{ results: MediaItem[] }>('trending/all/day').then((r) => r.results),
    });
    const heroItems = useMemo(() => trending.filter((m) => m.backdrop_path && m.overview).slice(0, 8), [trending]);
    const { data: services = [] } = useStreamingServices();
    const onColor = useCallback((c: string) => setAmbient(c), []);


    return (
        <AmbientShell color={ambient}>
            <HomePageSEO trendingItems={trending} />
            <FAQSchema />

            {/* The header is sticky and transparent; pull the hero up underneath it. */}
            <div className="-mt-[88px]">
                <Hero items={heroItems} onColor={onColor} />
            </div>

            <main className="relative z-10 -mt-[9vh] space-y-14 md:space-y-16">
                <ContinueRow items={continueWatching} onRemove={removeContinue} />
                <AdblockNotice />
                {services.length > 0 && <ServiceStrip services={services} />}


                <MoodStrip onPick={(m) => { setMood(m); setAssistant(true); }} />

                <CollectionRow slug="trending-movies" />
                <CollectionRow slug="trending-series" />

                <div id="on-service" className="scroll-mt-28 space-y-14 md:space-y-16">
                    <Row
                        title={<ServiceTitle prefix="Movies on" services={services} value={movieService} onChange={setMovieService} />}
                        href={`/provider/${movieService}`}
                        type="movie"
                        path="discover/movie"
                        params={{ with_watch_providers: movieService, watch_region: 'US', sort_by: 'popularity.desc' }}
                    />
                    <Row
                        title={<ServiceTitle prefix="TV Series on" services={services} value={tvService} onChange={setTvService} />}
                        href={`/provider/${tvService}?type=tv`}
                        type="tv"
                        path="discover/tv"
                        params={{ with_watch_providers: tvService, watch_region: 'US', sort_by: 'popularity.desc' }}
                    />
                </div>

                <CollectionRow slug="acclaimed-movies" />
                <CollectionRow slug="acclaimed-shows" />
                <CollectionRow slug="popular-movies" />
                <CollectionRow slug="top-rated-series" />
                <CollectionRow slug="psychological-thrillers" />
                <CollectionRow slug="true-story" />
                <CollectionRow slug="time-travel" />
                <CollectionRow slug="heist-movies" />
            </main>

            <Footer />
            <BackToTop />
            <PickAssistant open={assistant} mood={mood} onClose={() => setAssistant(false)} />
        </AmbientShell>
    );
}
