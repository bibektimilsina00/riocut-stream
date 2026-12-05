import type { NextFetchEvent, NextRequest } from 'next/server';
import { createAuthMiddleware } from '@riocut/auth/middleware';
import { blockedKeys, keyForPath, takedownPage } from '@riocut/services/takedown';

const auth = createAuthMiddleware({
    signInPage: '/login',
    protectedPaths: ['/watchlist', '/watch-together'],
    cookieDomain: process.env.AUTH_COOKIE_DOMAIN,
}) as unknown as (req: NextRequest, ev: NextFetchEvent) => Promise<Response | undefined>;

/** Taken-down titles/matches (Admin → Takedowns) answer 451 before any cached page is served. */
export default async function middleware(req: NextRequest, ev: NextFetchEvent) {
    const key = keyForPath(req.nextUrl.pathname);
    if (key && (await blockedKeys()).has(key)) return takedownPage('/');
    return auth(req, ev);
}

export const config = {
    runtime: 'nodejs',
    matcher: ['/((?!api|ingest|_next/static|_next/image|favicon.ico|public).*)'],
};
