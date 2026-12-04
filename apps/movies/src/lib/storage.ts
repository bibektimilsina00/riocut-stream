import { trackEvent } from '@riocut/analytics/tracker';
import { createStorage, type BaseMediaItem } from '@riocut/ui/lib/storage';
import { getSession } from 'next-auth/react';
import type { MediaItem } from './tmdb';

const storage = createStorage<MediaItem & BaseMediaItem>('riocut');

const WATCHLIST_KEY = 'riocut_watchlist';

/** Send a signed-out visitor to sign in, coming back here afterwards. */
export function goToSignIn() {
    window.location.href = `/login?callbackUrl=${encodeURIComponent(location.pathname + location.search)}`;
}

/**
 * My List belongs to an account. Signed out: goes to sign in and returns false.
 * Signed in: saves on this device straight away (so buttons update) and on the account.
 */
export async function addToWatchlist(item: MediaItem, type: 'movie' | 'tv'): Promise<boolean> {
    if (!(await getSession())) { goToSignIn(); return false; }
    storage.addToWatchlist(item as MediaItem & BaseMediaItem, type);
    const title = 'title' in item ? item.title : item.name;
    fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mediaId: item.id, mediaType: type, title, posterPath: item.poster_path }),
    }).catch(() => {});
    trackEvent('watchlist_add', { type, tmdbId: item.id, title });
    return true;
}
export function removeFromWatchlist(id: number, type: 'movie' | 'tv') {
    storage.removeFromWatchlist(id, type);
    trackEvent('watchlist_remove', { type, tmdbId: id });
    fetch(`/api/watchlist?mediaId=${id}&mediaType=${type}`, { method: 'DELETE' }).catch(() => {});
}
/** Replace this device's copy with the account's list, so save buttons match it. */
export function setLocalWatchlist(items: { id: number; media_type: 'movie' | 'tv'; title: string; poster_path: string | null }[]) {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(items));
}
export const isInWatchlist = (id: number, type: 'movie' | 'tv') =>
    storage.isInWatchlist(id, type);
export const getWatchlist = () => storage.getWatchlist();

export const addToContinueWatching = (item: MediaItem, type: 'movie' | 'tv', progress = 0) =>
    storage.addToContinueWatching(item as MediaItem & BaseMediaItem, type, progress);
export const removeFromContinueWatching = (id: number, type: 'movie' | 'tv') =>
    storage.removeFromContinueWatching(id, type);
export const getContinueWatching = () => storage.getContinueWatching();

export const addToHistory = (item: MediaItem, type: 'movie' | 'tv') =>
    storage.addToHistory(item as MediaItem & BaseMediaItem, type);
export const getHistory = () => storage.getHistory();
export const clearHistory = () => storage.clearHistory();

export type ContinueWatchingItem = ReturnType<typeof getContinueWatching>[number];
