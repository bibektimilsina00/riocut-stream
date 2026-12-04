'use client';

import { trackEvent } from '@riocut/analytics/tracker';
import { useParams } from 'next/navigation';
import { useMovieDetails } from '@/lib/hooks/useTMDb';
import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { titleLanguages } from '@/lib/languages';
import { useProviderRanking } from '@/lib/hooks/useProviderRanking';
import Footer from '@/components/Footer';
import { AmbientShell } from '@/components/home/Ambient';
import { useDominantColor } from '@/components/home/Hero';
import { Row } from '@/components/home/Row';
import AdblockNotice from '@/components/home/AdblockNotice';
import { PlayerFrame, ServerBar, WatchInfo } from '@/components/watch/WatchUI';
import type { MediaItem } from '@/lib/api/tmdb';
import { useTrackWatching } from '@/lib/hooks/useTrackWatching';

interface VideoProvider {
  id: string;
  name: string;
  slug: string;
  languages?: string[];
  subtitleParam?: string | null;
  quality: string;
  isDefault: boolean;
  movieTemplate: string;
  tvTemplate: string;
  description?: string | null;
}

export default function WatchMoviePage() {
  const params = useParams();
  const movieId = Number(params?.id as string);

  const { data: movie, isLoading } = useMovieDetails(movieId);
  const {
    data: rawProviders = [],
    isLoading: providersLoading,
  } = useQuery<VideoProvider[]>({
    queryKey: ['video-providers'],
    queryFn: async () => {
      const r = await fetch('/api/video-providers');
      if (!r.ok) throw new Error('Failed to load providers');
      return r.json();
    },
    staleTime: 1000 * 60 * 10, // 10 min: providers list rarely changes
    gcTime: 1000 * 60 * 60,
  });

  useTrackWatching(movie, 'movie', { runtime: movie?.runtime });

  const [currentSourceIndex, setCurrentSourceIndex] = useState(0);
  const [isPlayerLoading, setIsPlayerLoading] = useState(true);

  // Best server for THIS title first (crowd-ranked; admin order breaks ties).
  const langs = useMemo(() => (movie ? titleLanguages(movie) : []), [movie]);
  const { ranked: providers, flagOf } = useProviderRanking(
    rawProviders, 'movie', movieId, currentSourceIndex, !isPlayerLoading, langs[0],
  );

  const similarMovies = (movie?.recommendations?.results?.length ? movie.recommendations.results : movie?.similar?.results) ?? [];
  const color = useDominantColor(movie?.backdrop_path);

  // Loading state — block only while movie details are coming in. Providers
  // load in parallel; their own skeleton renders below once `providersLoading`
  // resolves.
  if (isLoading || !movie) {
    return <div className="mx-auto max-w-[1500px] px-4 pt-2 md:px-10"><div className="shimmer aspect-video rounded-3xl" /></div>;
  }

  const currentSource = providers[currentSourceIndex];
  const baseEmbedUrl = currentSource?.movieTemplate
    .replace(/\{\{tmdbId\}\}/g, movieId.toString())
    .replace(/\{tmdbId\}/g, movieId.toString());
  const embedUrl = baseEmbedUrl;
  const runtime = movie.runtime ? `${Math.floor(movie.runtime / 60)}h ${movie.runtime % 60}m` : null;
  const noServers = !providersLoading && rawProviders.length === 0;

  return (
    <AmbientShell color={color}>
      <main className="relative z-10 mx-auto max-w-[1500px] px-4 pb-10 pt-2 md:px-10">
        {noServers ? (
          <div className="grid aspect-video place-items-center rounded-3xl border border-white/10 bg-black/40 text-center">
            <div>
              <p className="text-xl font-semibold">No servers are available right now</p>
              <p className="mt-1 text-white/60">Please try again later.</p>
            </div>
          </div>
        ) : (
          <PlayerFrame
            src={currentSource ? embedUrl : undefined}
            title={movie.title}
            loading={isPlayerLoading}
            serverName={currentSource?.name}
            backdrop={movie.backdrop_path}
            onLoad={() => { setIsPlayerLoading(false); trackEvent('play', { type: 'movie', tmdbId: movie.id, title: movie.title, server: currentSource?.slug }); }}
          />
        )}
        {!noServers && (
          <ServerBar
            providers={providers}
            current={currentSourceIndex}
            onSelect={(i) => { setIsPlayerLoading(true); setCurrentSourceIndex(i); }}
            flagOf={flagOf}
            loading={isPlayerLoading}
          />
        )}
        <AdblockNotice storageKey="riocut_adblock_watch_dismissed" className="mx-auto mt-3 flex w-full max-w-[calc((100svh-7.5rem)*16/9)] justify-center" />

        <div className="mt-8 max-w-4xl">
          <WatchInfo
            href={`/movie/${movie.id}`}
            title={movie.title}
            year={movie.release_date?.slice(0, 4)}
            runtime={runtime}
            rating={movie.vote_average}
            genres={movie.genres?.map((g) => g.name)}
            overview={movie.overview}
          />
        </div>
      </main>

      {similarMovies.length > 0 && (
        <div className="pb-6">
          <Row title="You Might Also Like" type="movie" items={similarMovies.filter((m) => m.poster_path) as unknown as MediaItem[]} />
        </div>
      )}
      <Footer />
    </AmbientShell>
  );
}
