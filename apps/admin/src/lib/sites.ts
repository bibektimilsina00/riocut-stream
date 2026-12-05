const PROD = process.env.NODE_ENV === 'production';
/** Public site origins, for "open on site" links. */
export const SITES: Record<string, string> = {
    movies: PROD ? 'https://riocut.com' : 'http://localhost:8000',
    sports: PROD ? 'https://sports.riocut.com' : 'http://localhost:5556',
    tv: PROD ? 'https://tv.riocut.com' : 'http://localhost:3333',
    blog: PROD ? 'https://blog.riocut.com' : 'http://localhost:4444',
};
/** Best guess at which site a path belongs to when no site filter is set. */
export const siteFor = (path: string, app?: string) =>
    SITES[app || (path.startsWith('/match') ? 'sports' : path.startsWith('/channel') ? 'tv' : path.startsWith('/blog') ? 'blog' : 'movies')] + path;
