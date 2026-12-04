'use client';

import { useEffect, useRef } from 'react';
import { addToContinueWatching, getContinueWatching, removeFromContinueWatching } from '@/lib/storage';
import type { MediaItem } from '@/lib/api/tmdb';

/** What the home page's Continue Watching rows read back, on top of the TMDB fields. */
export interface WatchExtra {
    season?: number;
    episode?: number;
    /** Minutes, from TMDB; used when the player never reports its position. */
    runtime?: number;
    /** Seconds left, when the player reported it. */
    secondsLeft?: number;
}

const FINISHED = 95; // percent
const SAVE_EVERY_MS = 10_000;

/**
 * Pull `currentTime`/`duration` out of a player's postMessage. Several embed players
 * (VidLink, vidsrc.cc, Videasy and others) post their position; each wraps it differently.
 */
export function readPlayerTime(raw: unknown): { t: number; d: number } | null {
    let msg = raw;
    if (typeof msg === 'string') {
        try { msg = JSON.parse(msg); } catch { return null; }
    }
    if (!msg || typeof msg !== 'object') return null;
    for (const o of [msg, (msg as { data?: unknown }).data]) {
        if (!o || typeof o !== 'object') continue;
        const r = o as Record<string, unknown>;
        const t = Number(r.currentTime ?? r.timestamp ?? r.time);
        const d = Number(r.duration);
        // Ignore junk: needs a real duration (up to 6h) and a position inside it.
        if (Number.isFinite(t) && Number.isFinite(d) && d > 60 && d < 6 * 3600 && t >= 0 && t <= d) return { t, d };
    }
    return null;
}

/** Records the title as "continue watching" while its watch page is open, with progress when the player reports it. */
export function useTrackWatching(item: MediaItem | undefined, type: 'movie' | 'tv', extra: WatchExtra) {
    const extraRef = useRef(extra);
    extraRef.current = extra;
    const { season, episode } = extra;

    useEffect(() => {
        if (!item) return;
        const slim = {
            id: item.id,
            poster_path: item.poster_path,
            backdrop_path: item.backdrop_path,
            vote_average: item.vote_average,
            genre_ids: item.genre_ids ?? [],
            ...('title' in item ? { title: item.title, release_date: item.release_date } : { name: item.name, first_air_date: item.first_air_date }),
        };
        // Keep progress from an earlier visit to the same episode.
        const prev = getContinueWatching().find((i) => i.id === item.id && i.media_type === type) as
            | (WatchExtra & { progress?: number }) | undefined;
        const sameEpisode = prev && prev.season === season && prev.episode === episode;
        const save = (progress: number, secondsLeft?: number) =>
            addToContinueWatching({ ...slim, ...extraRef.current, secondsLeft } as unknown as MediaItem, type, progress);
        save(sameEpisode ? prev.progress ?? 0 : 0, sameEpisode ? prev.secondsLeft : undefined);

        let lastSave = 0;
        const onMessage = (e: MessageEvent) => {
            if (e.origin === window.location.origin) return;
            const time = readPlayerTime(e.data);
            if (!time || Date.now() - lastSave < SAVE_EVERY_MS) return;
            lastSave = Date.now();
            const progress = (time.t / time.d) * 100;
            if (type === 'movie' && progress >= FINISHED) removeFromContinueWatching(item.id, type);
            else save(progress, Math.round(time.d - time.t));
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, [item, type, season, episode]);
}
