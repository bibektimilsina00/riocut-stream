import { prisma } from '@riocut/db';

export type PublicAnnouncement = { id: string; title: string; message: string; type: string; link: string | null };
export const ANNOUNCEMENT_APPS = ['movies', 'sports', 'tv', 'blog'] as const;

let cache: { at: number; rows: (PublicAnnouncement & { apps: string[] })[] } | null = null;

/** Live announcements for one site. Cached in memory for 60 s, so traffic never hits the DB per view. */
export async function getActiveAnnouncements(app: string): Promise<PublicAnnouncement[]> {
    if (!cache || Date.now() - cache.at > 60_000) {
        const now = new Date();
        const rows = await prisma.systemNotification.findMany({
            where: { isActive: true, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }], AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }] },
            orderBy: { createdAt: 'desc' },
            take: 5,
            select: { id: true, title: true, message: true, type: true, link: true, apps: true, expiresAt: true, startsAt: true },
        });
        cache = { at: Date.now(), rows: rows.map(({ expiresAt: _e, startsAt: _s, ...r }) => r) };
    }
    return cache.rows.filter((r) => !r.apps.length || r.apps.includes(app)).map(({ apps: _a, ...r }) => r);
}

/** `export const GET = announcementsRoute('movies')` in each site's app/api/announcements/route.ts. */
export function announcementsRoute(app: (typeof ANNOUNCEMENT_APPS)[number]) {
    return async function GET() {
        const items = await getActiveAnnouncements(app).catch(() => []);
        return Response.json(items, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60' } });
    };
}
