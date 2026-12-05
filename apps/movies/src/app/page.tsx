import { HydrationBoundary } from '@tanstack/react-query';
import HomePage from '@/components/home/HomePage';
import { listState } from '@/lib/tmdb-server';
import type { MediaItem } from '@/lib/api/tmdb';

// Rebuilt at most every 10 minutes; the hero's data is in the HTML, so its backdrop starts loading at once.
export const revalidate = 600;

export default async function Page() {
    const state = await listState(['home-trending-all'], 'trending/all/day', (r: { results: MediaItem[] }) => r.results);
    return (
        <HydrationBoundary state={state}>
            <HomePage />
        </HydrationBoundary>
    );
}
