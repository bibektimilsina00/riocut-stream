/** The home page's poster rows. Each also has a full page at /browse/<slug>. */
export interface Collection {
    title: string;
    type: 'movie' | 'tv';
    path: string;
    params?: Record<string, string | number>;
}

export const COLLECTIONS: Record<string, Collection> = {
    'trending-movies': { title: 'Trending Movies', type: 'movie', path: 'trending/movie/week' },
    'trending-series': { title: 'Trending Series', type: 'tv', path: 'trending/tv/week' },
    'acclaimed-movies': { title: 'Critically Acclaimed Movies', type: 'movie', path: 'discover/movie', params: { sort_by: 'vote_average.desc', 'vote_count.gte': 8000 } },
    'acclaimed-shows': { title: 'Critically Acclaimed Shows', type: 'tv', path: 'discover/tv', params: { sort_by: 'vote_average.desc', 'vote_count.gte': 3000 } },
    'popular-movies': { title: 'Popular Movies', type: 'movie', path: 'movie/popular' },
    'top-rated-series': { title: 'Top Rated Series', type: 'tv', path: 'tv/top_rated' },
    'psychological-thrillers': { title: 'Psychological Thrillers', type: 'movie', path: 'discover/movie', params: { with_keywords: 12565, sort_by: 'vote_count.desc' } },
    'true-story': { title: 'Based on a True Story', type: 'movie', path: 'discover/movie', params: { with_keywords: 9672, sort_by: 'vote_count.desc' } },
    'time-travel': { title: 'Time Travel', type: 'movie', path: 'discover/movie', params: { with_keywords: 4379, sort_by: 'vote_count.desc' } },
    'heist-movies': { title: 'Heist Movies', type: 'movie', path: 'discover/movie', params: { with_keywords: 10051, sort_by: 'vote_count.desc' } },
};
