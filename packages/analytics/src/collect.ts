import { prisma, Prisma } from '@riocut/db';
import type { RiocutApp } from './client';

/** What the browser tracker sends. Everything is re-validated here: the body is untrusted. */
type Payload =
    | {
          t: 'pageview' | 'event';
          id: string;
          vid: string;
          sid: string;
          path: string;
          title?: string;
          ref?: string;
          name?: string;
          props?: Record<string, unknown>;
          lang?: string;
          screen?: string;
      }
    | { t: 'leave'; id: string; ms: number };

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|monitor|curl|wget|python|axios|node-fetch|go-http/i;
const ID = /^[A-Za-z0-9_-]{8,64}$/;
const NAME = /^[a-z][a-z0-9_]{0,39}$/;

const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** Tiny UA parser, good enough for dashboard buckets. ponytail: swap for ua-parser-js if exact versions matter. */
export function parseUA(ua: string) {
    const device = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua) ? 'tablet' : /Mobi|iPhone|iPod|Android/i.test(ua) ? 'mobile' : 'desktop';
    const browser =
        /Edg\//.test(ua) ? 'Edge'
        : /OPR\/|Opera/.test(ua) ? 'Opera'
        : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
        : /Firefox\/|FxiOS/.test(ua) ? 'Firefox'
        : /CriOS|Chrome\//.test(ua) ? 'Chrome'
        : /Safari\//.test(ua) ? 'Safari'
        : 'Other';
    const os =
        /Windows/.test(ua) ? 'Windows'
        : /iPhone|iPad|iPod/.test(ua) ? 'iOS'
        : /Android/.test(ua) ? 'Android'
        : /Mac OS X|Macintosh/.test(ua) ? 'macOS'
        : /CrOS/.test(ua) ? 'ChromeOS'
        : /Linux/.test(ua) ? 'Linux'
        : 'Other';
    return { device, browser, os };
}

function referrerHost(ref: string | null, selfHost: string | null) {
    if (!ref) return null;
    try {
        const h = new URL(ref).hostname.replace(/^www\./, '');
        // Hops between our own sites (riocut.com ↔ sports.riocut.com) are navigation, not acquisition.
        const root = (selfHost ?? '').split(':')[0].split('.').slice(-2).join('.');
        if (!h || (root && (h === root || h.endsWith('.' + root)))) return null;
        return h.slice(0, 120);
    } catch {
        return null;
    }
}

/**
 * Route handler factory: `export const POST = collect('movies', async () => (await auth())?.user?.id)`.
 * Always answers 204 so a broken payload never shows up as a console error for visitors.
 */
export function collect(app: RiocutApp, getUserId?: () => Promise<string | null | undefined>) {
    return async function POST(req: Request) {
        const done = new Response(null, { status: 204 });
        const ua = req.headers.get('user-agent') ?? '';
        if (!ua || BOT.test(ua)) return done;
        const raw = await req.text();
        if (raw.length > 8000) return done;

        let p: Payload;
        try {
            p = JSON.parse(raw);
        } catch {
            return done;
        }
        if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !ID.test(p.id)) return done;

        try {
            if (p.t === 'leave') {
                const ms = Math.round(Number(p.ms));
                if (Number.isFinite(ms) && ms > 0) {
                    // Cap at 4h: a forgotten tab shouldn't wreck averages.
                    await prisma.analyticsEvent.updateMany({ where: { id: p.id, type: 'pageview' }, data: { duration: Math.min(ms, 4 * 3600_000) } });
                }
                return done;
            }
            if ((p.t !== 'pageview' && p.t !== 'event') || !ID.test(p.vid) || !ID.test(p.sid)) return done;
            const name = p.t === 'event' ? str(p.name, 40) : null;
            if (p.t === 'event' && (!name || !NAME.test(name))) return done;

            const path = str(p.path, 500) ?? '/';
            let utm: { s: string | null; m: string | null; c: string | null } = { s: null, m: null, c: null };
            try {
                const q = new URL(path, 'http://x').searchParams;
                utm = { s: str(q.get('utm_source'), 80), m: str(q.get('utm_medium'), 80), c: str(q.get('utm_campaign'), 120) };
            } catch { /* keep nulls */ }

            let props: Prisma.InputJsonValue | undefined;
            if (p.props && typeof p.props === 'object' && !Array.isArray(p.props)) {
                const clean: Record<string, string | number | boolean> = {};
                for (const [k, v] of Object.entries(p.props).slice(0, 20)) {
                    if (!/^[a-zA-Z0-9_]{1,40}$/.test(k)) continue;
                    if (typeof v === 'string') clean[k] = v.slice(0, 300);
                    else if (typeof v === 'number' && Number.isFinite(v)) clean[k] = v;
                    else if (typeof v === 'boolean') clean[k] = v;
                }
                props = clean;
            }

            const userId = getUserId ? await getUserId().catch(() => null) : null;
            const country = str(req.headers.get('cf-ipcountry'), 2)?.toUpperCase();

            await prisma.analyticsEvent.create({
                data: {
                    id: p.id,
                    app,
                    type: p.t,
                    name,
                    path: path.split('?')[0] || '/',
                    title: str(p.title, 200),
                    referrer: referrerHost(str(p.ref, 500), req.headers.get('host')),
                    utmSource: utm.s,
                    utmMedium: utm.m,
                    utmCampaign: utm.c,
                    visitorId: p.vid,
                    sessionId: p.sid,
                    userId: userId || null,
                    country: country && country !== 'XX' && country !== 'T1' ? country : null,
                    ...parseUA(ua),
                    language: str(p.lang, 16),
                    screen: str(p.screen, 16),
                    props,
                },
            });
        } catch (e) {
            // Duplicate ids (double-sent beacons) land here too; neither is worth surfacing.
            if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) console.error('[analytics] collect failed', e);
        }
        return done;
    };
}
