"use client";

import { trackEvent } from '@riocut/analytics/tracker';
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useTVDetails } from "@/lib/hooks/useTMDb";
import { useState, useEffect, useMemo } from "react";
import { titleLanguages } from '@/lib/languages';
import { useProviderRanking } from "@/lib/hooks/useProviderRanking";
import { getSeasonDetails, type Episode } from "@/lib/api/tmdb";
import Footer from '@/components/Footer';
import { AmbientShell } from '@/components/home/Ambient';
import { useDominantColor } from '@/components/home/Hero';
import { Row } from '@/components/home/Row';
import AdblockNotice from '@/components/home/AdblockNotice';
import { EpisodePicker, PlayerFrame, ServerBar, WatchInfo } from '@/components/watch/WatchUI';
import type { MediaItem } from '@/lib/api/tmdb';
import { useTrackWatching } from "@/lib/hooks/useTrackWatching";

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

export default function WatchTVPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const tvId = Number(params?.id as string);

  // Get season and episode from URL params or default to 1
  const initialSeason = Number(searchParams?.get("season")) || 1;
  const initialEpisode = Number(searchParams?.get("episode")) || 1;

  const { data: tv, isLoading } = useTVDetails(tvId);
  const [rawProviders, setProviders] = useState<VideoProvider[]>([]);
  const [currentSourceIndex, setCurrentSourceIndex] = useState(0);
  const [selectedSeason, setSelectedSeason] = useState(initialSeason);
  const [selectedEpisode, setSelectedEpisode] = useState(initialEpisode);
  const [isPlayerLoading, setIsPlayerLoading] = useState(true);
  const [providersLoading, setProvidersLoading] = useState(true);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [episodesLoading, setEpisodesLoading] = useState(false);

  // Best server for THIS show first (crowd-ranked; admin order breaks ties).
  const langs = useMemo(() => (tv ? titleLanguages(tv) : []), [tv]);
  const { ranked: providers, flagOf } = useProviderRanking(
    rawProviders, "tv", tvId, currentSourceIndex, !isPlayerLoading, langs[0],
  );

  const similarShows = (tv?.recommendations?.results?.length ? tv.recommendations.results : tv?.similar?.results) ?? [];
  const color = useDominantColor(tv?.backdrop_path);

  // Fetch video providers
  useEffect(() => {
    const fetchProviders = async () => {
      try {
        const response = await fetch("/api/video-providers");
        if (response.ok) {
          const data = await response.json();
          setProviders(data);
        }
      } catch (error) {
        console.error("Error fetching video providers:", error);
      } finally {
        setProvidersLoading(false);
      }
    };

    fetchProviders();
  }, []);

  // Fetch episodes for selected season
  useEffect(() => {
    const fetchEpisodes = async () => {
      if (!tvId || !selectedSeason) return;

      setEpisodesLoading(true);
      try {
        const seasonData = await getSeasonDetails(tvId, selectedSeason);
        setEpisodes(seasonData.episodes || []);
      } catch (error) {
        console.error("Error fetching episodes:", error);
        setEpisodes([]);
      } finally {
        setEpisodesLoading(false);
      }
    };

    fetchEpisodes();
  }, [tvId, selectedSeason]);

  // Update URL when season/episode changes
  useEffect(() => {
    setIsPlayerLoading(true);
    const newUrl = `/tv/${tvId}/watch?season=${selectedSeason}&episode=${selectedEpisode}`;
    router.replace(newUrl, { scroll: false });
  }, [selectedSeason, selectedEpisode, tvId, router]);

  if (isLoading || !tv) {
    return <div className="mx-auto max-w-[1500px] px-4 pt-2 md:px-10"><div className="shimmer aspect-video rounded-3xl" /></div>;
  }

  const currentSource = providers[currentSourceIndex];
  const fill = (t: string) => t
    .replace(/\{\{?tmdbId\}?\}/g, String(tvId))
    .replace(/\{\{?season\}?\}/g, String(selectedSeason))
    .replace(/\{\{?episode\}?\}/g, String(selectedEpisode));
  const embedUrl = currentSource ? fill(currentSource.tvTemplate) : undefined;
  const availableSeasons = tv.seasons?.filter((s) => s.season_number > 0) || [];
  const episodeCount = tv.seasons?.find((s) => s.season_number === selectedSeason)?.episode_count || 20;
  const current = episodes.find((e) => e.episode_number === selectedEpisode);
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
            title={`${tv.name} - S${selectedSeason}E${selectedEpisode}`}
            loading={isPlayerLoading}
            serverName={currentSource?.name}
            backdrop={current?.still_path ?? tv.backdrop_path}
            onLoad={() => { setIsPlayerLoading(false); trackEvent('play', { type: 'tv', tmdbId: tv.id, title: tv.name, season: selectedSeason, episode: selectedEpisode, server: currentSource?.slug }); }}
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

        <div className="mt-8">
          <EpisodePicker
            seasons={availableSeasons}
            season={selectedSeason}
            episode={selectedEpisode}
            episodes={episodes}
            fallbackCount={episodeCount}
            loading={episodesLoading}
            backdrop={tv.backdrop_path}
            onSeason={(n) => { setSelectedSeason(n); setSelectedEpisode(1); setIsPlayerLoading(true); }}
            onEpisode={(n) => { setSelectedEpisode(n); setIsPlayerLoading(true); }}
          />
        </div>

        <div className="mt-10 max-w-4xl">
          <WatchInfo
            href={`/tv/${tv.id}`}
            title={tv.name}
            subtitle={`Season ${selectedSeason} · Episode ${selectedEpisode}${current?.name ? ` · ${current.name}` : ''}`}
            year={tv.first_air_date?.slice(0, 4)}
            runtime={current?.runtime ? `${current.runtime}m` : null}
            rating={tv.vote_average}
            genres={tv.genres?.map((g) => g.name)}
            overview={current?.overview || tv.overview}
          />
        </div>
      </main>

      {similarShows.length > 0 && (
        <div className="pb-6">
          <Row title="You Might Also Like" type="tv" items={similarShows.filter((m) => m.poster_path) as unknown as MediaItem[]} />
        </div>
      )}
      <Footer />
    </AmbientShell>
  );
}
