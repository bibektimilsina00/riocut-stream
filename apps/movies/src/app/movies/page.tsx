import { HydrationBoundary } from '@tanstack/react-query';
import CatalogPage from '@/components/home/CatalogPage';
import { catalogHeroPath, pickHero } from '@/components/home/tmdb';
import { listState } from '@/lib/tmdb-server';

// Rebuilt at most every 10 minutes, with the hero's data in the HTML.
export const revalidate = 600;

export default async function MoviesPage() {
    const state = await listState(['catalog-hero', 'movie'], catalogHeroPath('movie'), pickHero);
    return (
        <HydrationBoundary state={state}>
            <CatalogPage type="movie" />
        </HydrationBoundary>
    );
}
