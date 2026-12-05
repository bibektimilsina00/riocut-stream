import { prisma, Prisma } from '@riocut/db';

/**
 * Query layer for the first-party analytics in `AnalyticsEvent` (written by packages/analytics).
 * Everything is plain Postgres; "createdAt" is a UTC timestamp without time zone.
 */

export const APPS = ['movies', 'sports', 'tv', 'blog'] as const;

/** Columns a dashboard filter may target (whitelist: these names go into SQL). */
export const FILTERS = {
    path: '"path"',
    referrer: '"referrer"',
    country: '"country"',
    device: '"device"',
    browser: '"browser"',
    os: '"os"',
    language: '"language"',
    utmSource: '"utmSource"',
    utmMedium: '"utmMedium"',
    utmCampaign: '"utmCampaign"',
    screen: '"screen"',
} as const;
export type FilterKey = keyof typeof FILTERS;

export interface Query {
    from: Date;
    to: Date;
    tz: string;
    app: string | null;
    filters: Partial<Record<FilterKey, string>>;
}

const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(typeof v === 'object' ? String(v) : v));
const ts = (d: Date) => Prisma.sql`(${d.toISOString()}::timestamptz AT TIME ZONE 'UTC')`;
const local = (tz: string) => Prisma.sql`(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz})`;

/** WHERE clause shared by every query: range + app + filters. */
function where(q: Query, from = q.from, to = q.to) {
    const parts = [Prisma.sql`"createdAt" >= ${ts(from)}`, Prisma.sql`"createdAt" < ${ts(to)}`];
    if (q.app) parts.push(Prisma.sql`"app" = ${q.app}`);
    for (const [k, v] of Object.entries(q.filters)) {
        const col = FILTERS[k as FilterKey];
        if (!col || v === undefined) continue;
        parts.push(v === '(none)' ? Prisma.sql`${Prisma.raw(col)} IS NULL` : Prisma.sql`${Prisma.raw(col)} = ${v}`);
    }
    return Prisma.join(parts, ' AND ');
}
const appOnly = (q: Query) => (q.app ? Prisma.sql`"app" = ${q.app}` : Prisma.sql`TRUE`);

// ---------------------------------------------------------------- KPIs

export async function kpis(q: Query, from = q.from, to = q.to) {
    const w = where(q, from, to);
    const [r] = await prisma.$queryRaw<Record<string, unknown>[]>`
        WITH e AS (SELECT * FROM "AnalyticsEvent" WHERE ${w}),
        s AS (
            SELECT "sessionId",
                   count(*) FILTER (WHERE type = 'pageview') AS pv,
                   EXTRACT(EPOCH FROM max("createdAt" + make_interval(secs => coalesce(duration, 0) / 1000.0)) - min("createdAt")) AS dur
            FROM e GROUP BY "sessionId"
        ),
        v AS (SELECT DISTINCT "visitorId" FROM e)
        SELECT
            (SELECT count(*) FROM v) AS visitors,
            (SELECT count(*) FROM (
                SELECT a."visitorId" FROM "AnalyticsEvent" a JOIN v USING ("visitorId")
                WHERE ${appOnly(q)} GROUP BY a."visitorId" HAVING min(a."createdAt") >= ${ts(from)}
            ) x) AS new_visitors,
            (SELECT count(*) FROM e WHERE type = 'pageview') AS pageviews,
            (SELECT count(*) FROM s) AS sessions,
            (SELECT count(*) FROM s WHERE pv <= 1) AS bounces,
            (SELECT coalesce(avg(dur), 0) FROM s) AS avg_session_s,
            (SELECT coalesce(avg(duration), 0) FROM e WHERE type = 'pageview' AND duration IS NOT NULL) AS avg_page_ms,
            (SELECT count(*) FROM e WHERE type = 'event' AND name = 'play') AS plays,
            (SELECT count(DISTINCT "sessionId") FROM e WHERE type = 'event' AND name = 'play') AS play_sessions,
            (SELECT coalesce(sum(duration), 0) FROM e WHERE type = 'pageview' AND path LIKE '%/watch%') AS watch_ms,
            (SELECT count(*) FROM e WHERE type = 'event' AND name = 'search') AS searches,
            (SELECT count(DISTINCT "userId") FROM e WHERE "userId" IS NOT NULL) AS signed_in_users`;
    const sessions = n(r.sessions);
    return {
        visitors: n(r.visitors),
        newVisitors: n(r.new_visitors),
        pageviews: n(r.pageviews),
        sessions,
        bounceRate: sessions ? (n(r.bounces) / sessions) * 100 : 0,
        avgSessionSec: n(r.avg_session_s),
        avgPageSec: n(r.avg_page_ms) / 1000,
        viewsPerSession: sessions ? n(r.pageviews) / sessions : 0,
        plays: n(r.plays),
        playRate: sessions ? (n(r.play_sessions) / sessions) * 100 : 0,
        watchHours: n(r.watch_ms) / 3_600_000,
        searches: n(r.searches),
        signedInUsers: n(r.signed_in_users),
    };
}

// ---------------------------------------------------------------- time series

export function bucketFor(q: Query): 'hour' | 'day' | 'week' {
    const days = (q.to.getTime() - q.from.getTime()) / 86_400_000;
    return days <= 2 ? 'hour' : days <= 120 ? 'day' : 'week';
}

export async function series(q: Query) {
    const unit = bucketFor(q);
    const u = Prisma.raw(`'${unit}'`);
    const step = Prisma.raw(`'1 ${unit}'`);
    const loc = local(q.tz);
    const rows = await prisma.$queryRaw<Record<string, unknown>[]>`
        WITH b AS (
            SELECT generate_series(
                date_trunc(${u}, (${ts(q.from)} AT TIME ZONE 'UTC') AT TIME ZONE ${q.tz}),
                date_trunc(${u}, ((${ts(q.to)} - interval '1 second') AT TIME ZONE 'UTC') AT TIME ZONE ${q.tz}),
                interval ${step}
            ) AS b
        ),
        a AS (
            SELECT date_trunc(${u}, ${loc}) AS b,
                   count(*) FILTER (WHERE type = 'pageview') AS pageviews,
                   count(DISTINCT "visitorId") AS visitors,
                   count(DISTINCT "sessionId") AS sessions,
                   count(*) FILTER (WHERE type = 'event' AND name = 'play') AS plays
            FROM "AnalyticsEvent" WHERE ${where(q)} GROUP BY 1
        ),
        u AS (
            SELECT date_trunc(${u}, (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${q.tz})) AS b, count(*) AS signups
            FROM "User" WHERE "createdAt" >= ${ts(q.from)} AND "createdAt" < ${ts(q.to)} GROUP BY 1
        )
        SELECT to_char(b.b, 'YYYY-MM-DD"T"HH24:MI') AS t,
               coalesce(a.pageviews, 0) AS pageviews, coalesce(a.visitors, 0) AS visitors,
               coalesce(a.sessions, 0) AS sessions, coalesce(a.plays, 0) AS plays, coalesce(u.signups, 0) AS signups
        FROM b LEFT JOIN a USING (b) LEFT JOIN u USING (b) ORDER BY b.b`;
    return {
        unit,
        points: rows.map((r) => ({
            t: String(r.t),
            pageviews: n(r.pageviews),
            visitors: n(r.visitors),
            sessions: n(r.sessions),
            plays: n(r.plays),
            signups: n(r.signups),
        })),
    };
}

// ---------------------------------------------------------------- breakdowns

export type Row = { name: string; visitors: number; views: number; extra?: number };
const rows = (r: Record<string, unknown>[]): Row[] =>
    r.map((x) => ({ name: x.name === null ? '(none)' : String(x.name), visitors: n(x.visitors), views: n(x.views), ...(x.extra !== undefined ? { extra: n(x.extra) } : {}) }));

/** Top values of one column among pageviews; `extra` = avg seconds on page for paths. */
async function top(q: Query, col: FilterKey | 'title' | 'app', limit = 10, nulls = false) {
    const c = Prisma.raw(col === 'title' ? '"title"' : col === 'app' ? '"app"' : FILTERS[col]);
    const extra = col === 'path' ? Prisma.sql`, round(avg(duration) / 1000.0) AS extra` : Prisma.empty;
    return rows(await prisma.$queryRaw`
        SELECT ${c} AS name, count(DISTINCT "visitorId") AS visitors, count(*) AS views ${extra}
        FROM "AnalyticsEvent" WHERE ${where(q)} AND type = 'pageview' ${nulls ? Prisma.empty : Prisma.sql`AND ${c} IS NOT NULL`}
        GROUP BY 1 ORDER BY views DESC LIMIT ${limit}`);
}

/** First (entry) or last (exit) page of each session. */
async function edgePages(q: Query, which: 'entry' | 'exit') {
    const dir = Prisma.raw(which === 'entry' ? 'ASC' : 'DESC');
    return rows(await prisma.$queryRaw`
        SELECT path AS name, count(DISTINCT "visitorId") AS visitors, count(*) AS views FROM (
            SELECT DISTINCT ON ("sessionId") "sessionId", "visitorId", path
            FROM "AnalyticsEvent" WHERE ${where(q)} AND type = 'pageview'
            ORDER BY "sessionId", "createdAt" ${dir}
        ) x GROUP BY 1 ORDER BY views DESC LIMIT 10`);
}

export async function breakdowns(q: Query) {
    const [pages, titles, entry, exit, referrers, utmSource, utmMedium, utmCampaign, countries, devices, browsers, os, languages, screens, apps] =
        await Promise.all([
            top(q, 'path', 15), top(q, 'title', 15), edgePages(q, 'entry'), edgePages(q, 'exit'),
            top(q, 'referrer', 15, true), top(q, 'utmSource'), top(q, 'utmMedium'), top(q, 'utmCampaign'),
            top(q, 'country', 20), top(q, 'device'), top(q, 'browser'), top(q, 'os'), top(q, 'language'), top(q, 'screen'), top(q, 'app'),
        ]);
    // A null referrer means the visitor typed the URL or came from a bookmark/app.
    for (const r of referrers) if (r.name === '(none)') r.name = 'Direct / none';
    return { pages, titles, entry, exit, referrers, utmSource, utmMedium, utmCampaign, countries, devices, browsers, os, languages, screens, apps };
}

// ---------------------------------------------------------------- events & content

export async function events(q: Query) {
    const r = await prisma.$queryRaw<Record<string, unknown>[]>`
        SELECT name, count(*) AS views, count(DISTINCT "visitorId") AS visitors
        FROM "AnalyticsEvent" WHERE ${where(q)} AND type = 'event' AND name <> 'web_vital' GROUP BY name ORDER BY views DESC`;
    return rows(r);
}

// ---------------------------------------------------------------- speed (Web Vitals from real visitors)

/** p75 per metric (Google's yardstick), good/poor shares, and the slowest page types by LCP. */
export async function speed(q: Query) {
    const [metrics, pages] = await Promise.all([
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT props->>'metric' AS metric,
                   percentile_cont(0.75) WITHIN GROUP (ORDER BY (props->>'value')::float) AS p75,
                   count(*) AS samples,
                   count(*) FILTER (WHERE props->>'rating' = 'good') AS good,
                   count(*) FILTER (WHERE props->>'rating' = 'poor') AS poor
            FROM "AnalyticsEvent"
            WHERE ${where(q)} AND type = 'event' AND name = 'web_vital'
            GROUP BY 1`,
        // Ids collapse to :id so /movie/550 and /movie/27205 count as one page type.
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT regexp_replace(split_part(path, '?', 1), '/[0-9]+', '/:id', 'g') AS page,
                   percentile_cont(0.75) WITHIN GROUP (ORDER BY (props->>'value')::float) AS p75,
                   count(*) AS samples
            FROM "AnalyticsEvent"
            WHERE ${where(q)} AND type = 'event' AND name = 'web_vital' AND props->>'metric' = 'LCP'
            GROUP BY 1 HAVING count(*) >= 5 ORDER BY p75 DESC LIMIT 12`,
    ]);
    return {
        metrics: metrics.map((m) => ({ metric: String(m.metric), p75: n(m.p75), samples: n(m.samples), good: n(m.good), poor: n(m.poor) })),
        pages: pages.map((p) => ({ page: String(p.page), p75: n(p.p75), samples: n(p.samples) })),
    };
}

export async function content(q: Query) {
    const w = where(q);
    const [titles, sports, split, searches, zero, watched, servers, health, providers] = await Promise.all([
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT props->>'type' AS type, props->>'tmdbId' AS id, max(props->>'title') AS title,
                   count(DISTINCT "sessionId") AS plays, count(DISTINCT "visitorId") AS viewers
            FROM "AnalyticsEvent" WHERE ${w} AND type = 'event' AND name = 'play' AND props->>'type' IN ('movie', 'tv')
            GROUP BY 1, 2 ORDER BY plays DESC LIMIT 20`,
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT coalesce(props->>'title', props->>'match') AS name, count(DISTINCT "sessionId") AS views, count(DISTINCT "visitorId") AS visitors
            FROM "AnalyticsEvent" WHERE ${w} AND type = 'event' AND name = 'play' AND props->>'type' = 'sports'
            GROUP BY 1 ORDER BY views DESC LIMIT 15`,
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT props->>'type' AS name, count(DISTINCT "sessionId") AS views, count(DISTINCT "visitorId") AS visitors
            FROM "AnalyticsEvent" WHERE ${w} AND type = 'event' AND name = 'play' GROUP BY 1 ORDER BY views DESC`,
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT props->>'q' AS name, count(*) AS views, count(DISTINCT "visitorId") AS visitors,
                   round(avg((props->>'results')::numeric)) AS extra
            FROM "AnalyticsEvent" WHERE ${w} AND type = 'event' AND name = 'search' AND props ? 'q'
            GROUP BY 1 ORDER BY views DESC LIMIT 20`,
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT props->>'q' AS name, count(*) AS views, count(DISTINCT "visitorId") AS visitors
            FROM "AnalyticsEvent" WHERE ${w} AND type = 'event' AND name = 'search' AND props->>'results' = '0'
            GROUP BY 1 ORDER BY views DESC LIMIT 20`,
        // Page titles are read before the movie data loads, so prefer the title the play event carried.
        prisma.$queryRaw<Record<string, unknown>[]>`
            WITH t AS (
                SELECT path, max(props->>'title') AS title FROM "AnalyticsEvent"
                WHERE ${w} AND type = 'event' AND name = 'play' GROUP BY 1
            )
            SELECT e.path AS name, coalesce(max(t.title), max(e.title)) AS title, count(DISTINCT e."visitorId") AS visitors, sum(e.duration) AS ms
            FROM (SELECT * FROM "AnalyticsEvent" WHERE ${w} AND type = 'pageview' AND path ~ '^/(movie|tv)/[^/]+/watch') e
            LEFT JOIN t ON t.path = e.path
            GROUP BY 1 ORDER BY ms DESC NULLS LAST LIMIT 15`,
        prisma.$queryRaw<Record<string, unknown>[]>`
            WITH p AS (
                SELECT props->>'server' AS s, count(*) AS loads, count(DISTINCT props->>'tmdbId') AS titles
                FROM "AnalyticsEvent" WHERE ${w} AND type = 'event' AND name = 'play' AND props->>'type' IN ('movie', 'tv') GROUP BY 1
            ), a AS (
                SELECT props->>'from' AS s, count(*) AS away, count(*) FILTER (WHERE props->>'how' = 'next') AS via_next
                FROM "AnalyticsEvent" WHERE ${w} AND type = 'event' AND name = 'server_switch' GROUP BY 1
            )
            SELECT coalesce(p.s, a.s) AS slug, coalesce(p.loads, 0) AS loads, coalesce(p.titles, 0) AS titles,
                   coalesce(a.away, 0) AS away, coalesce(a.via_next, 0) AS via_next
            FROM p FULL JOIN a ON p.s = a.s WHERE coalesce(p.s, a.s) IS NOT NULL ORDER BY loads DESC`,
        // Crowd reports the player already sends (ok / bailed / timeout) — same range, all titles.
        prisma.videoProviderReport.groupBy({
            by: ['providerSlug', 'reason'],
            _count: { _all: true },
            where: { createdAt: { gte: q.from, lt: q.to } },
        }),
        prisma.videoProvider.findMany({ select: { slug: true, name: true, isEnabled: true, sortOrder: true } }),
    ]);

    const nameOf = new Map(providers.map((p) => [p.slug, p.name]));
    const rep = new Map<string, { ok: number; bailed: number; timeout: number }>();
    for (const h of health) {
        const r = rep.get(h.providerSlug) ?? { ok: 0, bailed: 0, timeout: 0 };
        if (h.reason === 'ok' || h.reason === 'bailed' || h.reason === 'timeout') r[h.reason] += h._count._all;
        rep.set(h.providerSlug, r);
    }
    const serverRows = servers.map((s) => {
        const slug = String(s.slug);
        const r = rep.get(slug) ?? { ok: 0, bailed: 0, timeout: 0 };
        rep.delete(slug);
        return { slug, name: nameOf.get(slug) ?? slug, loads: n(s.loads), titles: n(s.titles), away: n(s.away), viaNext: n(s.via_next), ...r };
    });
    // Servers with crowd reports but no tracked loads yet still deserve a row.
    for (const [slug, r] of rep) serverRows.push({ slug, name: nameOf.get(slug) ?? slug, loads: 0, titles: 0, away: 0, viaNext: 0, ...r });

    return {
        titles: titles.map((t) => ({ type: String(t.type), id: n(t.id), title: String(t.title ?? `#${t.id}`), plays: n(t.plays), viewers: n(t.viewers) })),
        sports: rows(sports),
        split: rows(split),
        searches: rows(searches),
        zeroSearches: rows(zero),
        watched: watched.map((x) => ({ path: String(x.name), title: String(x.title ?? x.name), visitors: n(x.visitors), hours: n(x.ms) / 3_600_000 })),
        servers: serverRows,
    };
}

// ---------------------------------------------------------------- behaviour

/** Movie-site watch funnel. Each step only counts sessions that also reached the step before it. */
export async function funnel(q: Query) {
    const [r] = await prisma.$queryRaw<Record<string, unknown>[]>`
        SELECT count(*) AS sessions,
               count(*) FILTER (WHERE detail OR watch) AS detail,
               count(*) FILTER (WHERE watch) AS watch,
               count(*) FILTER (WHERE watch AND play) AS play,
               count(*) FILTER (WHERE watch AND play AND watch_ms >= 300000) AS engaged
        FROM (
            SELECT "sessionId",
                   bool_or(type = 'pageview' AND path ~ '^/(movie|tv)/[^/]+$') AS detail,
                   bool_or(type = 'pageview' AND path ~ '^/(movie|tv)/[^/]+/watch') AS watch,
                   bool_or(type = 'event' AND name = 'play' AND props->>'type' IN ('movie', 'tv')) AS play,
                   coalesce(sum(duration) FILTER (WHERE type = 'pageview' AND path LIKE '%/watch%'), 0) AS watch_ms
            FROM "AnalyticsEvent" WHERE ${where(q)} AND app = 'movies' GROUP BY 1
        ) x`;
    return [
        { step: 'Visited the movie site', count: n(r.sessions) },
        { step: 'Opened a title', count: n(r.detail) },
        { step: 'Reached the player', count: n(r.watch) },
        { step: 'Video loaded', count: n(r.play) },
        { step: 'Watched 5+ min', count: n(r.engaged) },
    ];
}

/** Weekly cohorts over the last 8 weeks: of visitors first seen in week W, how many came back in week W+k. */
export async function retention(q: Query) {
    const r = await prisma.$queryRaw<Record<string, unknown>[]>`
        WITH f AS (
            SELECT "visitorId", date_trunc('week', min("createdAt")) AS w0
            FROM "AnalyticsEvent" WHERE ${appOnly(q)} GROUP BY 1
            HAVING min("createdAt") >= date_trunc('week', (now() AT TIME ZONE 'UTC') - interval '7 weeks')
        ),
        a AS (
            SELECT DISTINCT "visitorId", date_trunc('week', "createdAt") AS w
            FROM "AnalyticsEvent" WHERE ${appOnly(q)} AND "createdAt" >= date_trunc('week', (now() AT TIME ZONE 'UTC') - interval '7 weeks')
        )
        SELECT to_char(f.w0, 'YYYY-MM-DD') AS cohort,
               floor(EXTRACT(EPOCH FROM a.w - f.w0) / 604800)::int AS k,
               count(DISTINCT a."visitorId") AS c
        FROM f JOIN a USING ("visitorId") WHERE a.w >= f.w0 GROUP BY 1, 2 ORDER BY 1, 2`;
    const by = new Map<string, number[]>();
    for (const x of r) {
        const arr = by.get(String(x.cohort)) ?? [];
        arr[n(x.k)] = n(x.c);
        by.set(String(x.cohort), arr);
    }
    return [...by.entries()].map(([cohort, weeks]) => ({ cohort, size: weeks[0] ?? 0, weeks: Array.from({ length: weeks.length }, (_, i) => weeks[i] ?? 0) }));
}

/** Pageviews by local weekday (1 = Monday) × hour. */
export async function heatmap(q: Query) {
    const loc = local(q.tz);
    const r = await prisma.$queryRaw<Record<string, unknown>[]>`
        SELECT EXTRACT(ISODOW FROM ${loc})::int AS d, EXTRACT(HOUR FROM ${loc})::int AS h, count(*) AS c
        FROM "AnalyticsEvent" WHERE ${where(q)} AND type = 'pageview' GROUP BY 1, 2`;
    return r.map((x) => ({ d: n(x.d), h: n(x.h), c: n(x.c) }));
}

// ---------------------------------------------------------------- people & product

export async function people(q: Query) {
    const [split, topUsers] = await Promise.all([
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT count(DISTINCT "sessionId") FILTER (WHERE "userId" IS NOT NULL) AS signed_in,
                   count(DISTINCT "sessionId") AS total
            FROM "AnalyticsEvent" WHERE ${where(q)}`,
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT e."userId" AS id, u.name, u.email,
                   count(*) FILTER (WHERE e.type = 'pageview') AS views,
                   count(*) FILTER (WHERE e.type = 'event' AND e.name = 'play') AS plays,
                   coalesce(sum(e.duration) FILTER (WHERE e.path LIKE '%/watch%'), 0) AS watch_ms,
                   max(e."createdAt") AS last_seen
            FROM (SELECT * FROM "AnalyticsEvent" WHERE ${where(q)}) e JOIN "User" u ON u.id = e."userId"
            GROUP BY 1, 2, 3 ORDER BY watch_ms DESC, views DESC LIMIT 15`,
    ]);
    const total = n(split[0]?.total);
    return {
        signedInSessionShare: total ? (n(split[0]?.signed_in) / total) * 100 : 0,
        topUsers: topUsers.map((u) => ({
            id: String(u.id),
            name: u.name ? String(u.name) : null,
            email: u.email ? String(u.email) : null,
            views: n(u.views),
            plays: n(u.plays),
            watchHours: n(u.watch_ms) / 3_600_000,
            lastSeen: u.last_seen instanceof Date ? u.last_seen.toISOString() : String(u.last_seen),
        })),
    };
}

/** Counts from the product tables themselves (not tracking), for the same range. */
export async function product(q: Query) {
    const range = { gte: q.from, lt: q.to };
    const [totalUsers, newUsers, watchlistAdds, watchlistTotal, continueUpdates, rooms, chat, blogComments, matchComments, providerReports, languageReports] =
        await Promise.all([
            prisma.user.count(),
            prisma.user.count({ where: { createdAt: range } }),
            prisma.watchlistItem.count({ where: { addedAt: range } }),
            prisma.watchlistItem.count(),
            prisma.continueWatching.count({ where: { updatedAt: range } }),
            prisma.watchRoom.count({ where: { createdAt: range } }),
            prisma.chatMessage.count({ where: { createdAt: range } }),
            prisma.blogComment.count({ where: { createdAt: range } }),
            prisma.matchComment.count({ where: { createdAt: range } }),
            prisma.videoProviderReport.count({ where: { createdAt: range } }),
            prisma.titleLanguageReport.count({ where: { createdAt: range } }),
        ]);
    return { totalUsers, newUsers, watchlistAdds, watchlistTotal, continueUpdates, rooms, chat, blogComments, matchComments, providerReports, languageReports };
}

// ---------------------------------------------------------------- realtime

export async function realtime(app: string | null) {
    const q: Query = { from: new Date(Date.now() - 5 * 60_000), to: new Date(Date.now() + 60_000), tz: 'UTC', app, filters: {} };
    const w = where(q);
    const minutes: Query = { ...q, from: new Date(Date.now() - 30 * 60_000) };
    const [[c], pages, countries, devices, apps, recent, perMinute] = await Promise.all([
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT count(DISTINCT "visitorId") AS visitors, count(*) FILTER (WHERE type = 'pageview') AS views
            FROM "AnalyticsEvent" WHERE ${w}`,
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT DISTINCT ON ("visitorId") "visitorId", path, title FROM "AnalyticsEvent"
            WHERE ${w} AND type = 'pageview' ORDER BY "visitorId", "createdAt" DESC`,
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT country AS name, count(DISTINCT "visitorId") AS visitors, count(*) AS views
            FROM "AnalyticsEvent" WHERE ${w} GROUP BY 1 ORDER BY visitors DESC LIMIT 8`,
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT device AS name, count(DISTINCT "visitorId") AS visitors, count(*) AS views
            FROM "AnalyticsEvent" WHERE ${w} GROUP BY 1 ORDER BY visitors DESC`,
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT app AS name, count(DISTINCT "visitorId") AS visitors, count(*) AS views
            FROM "AnalyticsEvent" WHERE ${w} GROUP BY 1 ORDER BY visitors DESC`,
        prisma.analyticsEvent.findMany({
            where: { createdAt: { gte: new Date(Date.now() - 30 * 60_000) }, ...(app ? { app } : {}) },
            orderBy: { createdAt: 'desc' },
            take: 25,
            select: { id: true, createdAt: true, app: true, type: true, name: true, path: true, title: true, country: true, device: true, browser: true, props: true },
        }),
        prisma.$queryRaw<Record<string, unknown>[]>`
            WITH b AS (SELECT generate_series(date_trunc('minute', (now() AT TIME ZONE 'UTC') - interval '29 minutes'), date_trunc('minute', now() AT TIME ZONE 'UTC'), interval '1 minute') AS b)
            SELECT to_char(b.b, 'YYYY-MM-DD"T"HH24:MI:00"Z"') AS t, count(e.*) FILTER (WHERE e.type = 'pageview') AS views
            FROM b LEFT JOIN "AnalyticsEvent" e ON date_trunc('minute', e."createdAt") = b.b AND ${where(minutes)}
            GROUP BY b.b ORDER BY b.b`,
    ]);
    // Current page of each active visitor, counted.
    const byPath = new Map<string, { name: string; title: string | null; visitors: number }>();
    for (const p of pages) {
        const k = String(p.path);
        const cur = byPath.get(k) ?? { name: k, title: p.title ? String(p.title) : null, visitors: 0 };
        cur.visitors++;
        byPath.set(k, cur);
    }
    return {
        visitors: n(c.visitors),
        views: n(c.views),
        pages: [...byPath.values()].sort((a, b) => b.visitors - a.visitors).slice(0, 10),
        countries: rows(countries),
        devices: rows(devices),
        apps: rows(apps),
        perMinute: perMinute.map((m) => ({ t: String(m.t), views: n(m.views) })),
        recent: recent.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    };
}

// ---------------------------------------------------------------- input parsing

const RANGES: Record<string, number> = { '24h': 1, '7d': 7, '30d': 30, '90d': 90, '12m': 365 };

/** Parse ?range=7d|…|custom&from=&to=&tz=&app=&f.country=NP… into a Query. */
export function parseQuery(sp: URLSearchParams): Query {
    let tz = sp.get('tz') || 'UTC';
    try {
        new Intl.DateTimeFormat('en', { timeZone: tz });
    } catch {
        tz = 'UTC';
    }
    const now = Date.now();
    let from: Date, to: Date;
    const range = sp.get('range') || '7d';
    if (range === 'custom' && sp.get('from') && sp.get('to')) {
        from = new Date(sp.get('from')!);
        to = new Date(sp.get('to')!);
        if (isNaN(+from) || isNaN(+to) || to <= from) throw new Error('bad range');
        if (to.getTime() - from.getTime() > 400 * 86_400_000) from = new Date(to.getTime() - 400 * 86_400_000);
    } else {
        to = new Date(now);
        from = new Date(now - (RANGES[range] ?? 7) * 86_400_000);
    }
    const app = sp.get('app');
    const filters: Query['filters'] = {};
    for (const k of Object.keys(FILTERS) as FilterKey[]) {
        const v = sp.get(`f.${k}`);
        if (v) filters[k] = v.slice(0, 500);
    }
    return { from, to, tz, app: app && (APPS as readonly string[]).includes(app) ? app : null, filters };
}

// ---------------------------------------------------------------- sessions & journeys

/** /movie/550/watch → /movie/:id/watch, /match/football/abc → /match/:id, so journeys group by page kind. */
const NORM = Prisma.sql`regexp_replace(regexp_replace(path, '^/match/[^/]+/[^/]+', '/match/:id'), '/[0-9]+', '/:id', 'g')`;

export type SessionKind = 'all' | 'played' | 'bounced' | 'members';

export async function sessions(q: Query, page = 1, kind: SessionKind = 'all') {
    const w = where(q);
    const having = kind === 'played' ? Prisma.sql`played` : kind === 'bounced' ? Prisma.sql`pages <= 1 AND NOT played` : kind === 'members' ? Prisma.sql`uid IS NOT NULL` : Prisma.sql`TRUE`;
    const rows = await prisma.$queryRaw<Record<string, unknown>[]>`
        WITH s AS (
            SELECT "sessionId" AS id, min("visitorId") AS visitor, max("userId") AS uid,
                   min("createdAt") AS start,
                   EXTRACT(EPOCH FROM max("createdAt" + make_interval(secs => coalesce(duration, 0) / 1000.0)) - min("createdAt")) AS dur,
                   count(*) FILTER (WHERE type = 'pageview') AS pages,
                   count(*) FILTER (WHERE type = 'event') AS events,
                   coalesce(bool_or(type = 'event' AND name = 'play'), false) AS played,
                   min(country) AS country, min(device) AS device, min(browser) AS browser, min(referrer) AS referrer,
                   array_agg(DISTINCT app) AS apps,
                   (array_agg(path ORDER BY "createdAt") FILTER (WHERE type = 'pageview'))[1] AS entry,
                   (array_agg(path ORDER BY "createdAt" DESC) FILTER (WHERE type = 'pageview'))[1] AS exit
            FROM "AnalyticsEvent" WHERE ${w} GROUP BY 1
        )
        SELECT s.*, u.name AS user_name, count(*) OVER () AS total
        FROM s LEFT JOIN "User" u ON u.id = s.uid
        WHERE ${having} ORDER BY start DESC LIMIT 50 OFFSET ${(page - 1) * 50}`;
    const total = n(rows[0]?.total);
    return {
        total, page, pages: Math.max(1, Math.ceil(total / 50)),
        rows: rows.map((r) => ({
            id: String(r.id), visitor: String(r.visitor), user: r.uid ? { id: String(r.uid), name: String(r.user_name ?? 'Member') } : null,
            start: (r.start as Date).toISOString(), durationSec: n(r.dur), pages: n(r.pages), events: n(r.events), played: !!r.played,
            country: r.country as string | null, device: r.device as string | null, browser: r.browser as string | null, referrer: r.referrer as string | null,
            apps: (r.apps as string[]) ?? [], entry: r.entry as string | null, exit: r.exit as string | null,
        })),
    };
}

/** Everything one session did, in order. */
export async function sessionEvents(id: string) {
    const rows = await prisma.analyticsEvent.findMany({
        where: { sessionId: id }, orderBy: { createdAt: 'asc' }, take: 500,
        select: { id: true, createdAt: true, app: true, type: true, name: true, path: true, title: true, duration: true, props: true, referrer: true, country: true, device: true, browser: true, os: true, visitorId: true, userId: true, screen: true },
    });
    const visits = rows[0] ? await prisma.analyticsEvent.groupBy({ by: ['sessionId'], where: { visitorId: rows[0].visitorId } }).then((x) => x.length) : 0;
    return { events: rows, visits };
}

export async function journeys(q: Query, fromPage?: string | null) {
    const w = where(q);
    const [paths, next, pages] = await Promise.all([
        prisma.$queryRaw<Record<string, unknown>[]>`
            WITH pv AS (SELECT "sessionId", "createdAt", ${NORM} AS p FROM "AnalyticsEvent" WHERE ${w} AND type = 'pageview'),
            d AS (SELECT *, lag(p) OVER (PARTITION BY "sessionId" ORDER BY "createdAt") AS prev FROM pv),
            s AS (SELECT "sessionId", p, row_number() OVER (PARTITION BY "sessionId" ORDER BY "createdAt") AS rn FROM d WHERE prev IS DISTINCT FROM p),
            j AS (SELECT "sessionId", string_agg(p, ' → ' ORDER BY rn) FILTER (WHERE rn <= 4) AS path, max(rn) AS steps FROM s GROUP BY 1),
            pl AS (SELECT DISTINCT "sessionId" FROM "AnalyticsEvent" WHERE ${w} AND type = 'event' AND name = 'play')
            SELECT path, count(*) AS sessions, count(pl."sessionId") AS played, count(*) FILTER (WHERE steps > 4) AS longer, sum(count(*)) OVER () AS all_sessions
            FROM j LEFT JOIN pl USING ("sessionId") GROUP BY path ORDER BY sessions DESC LIMIT 15`,
        fromPage
            ? prisma.$queryRaw<Record<string, unknown>[]>`
                WITH pv AS (SELECT "sessionId", "createdAt", ${NORM} AS p FROM "AnalyticsEvent" WHERE ${w} AND type = 'pageview'),
                d AS (SELECT *, lag(p) OVER (PARTITION BY "sessionId" ORDER BY "createdAt") AS prev FROM pv),
                s AS (SELECT "sessionId", p, lead(p) OVER (PARTITION BY "sessionId" ORDER BY "createdAt") AS nxt FROM d WHERE prev IS DISTINCT FROM p)
                SELECT coalesce(nxt, '(left the site)') AS name, count(*) AS n FROM s WHERE p = ${fromPage} GROUP BY 1 ORDER BY n DESC LIMIT 12`
            : Promise.resolve([]),
        prisma.$queryRaw<Record<string, unknown>[]>`
            SELECT ${NORM} AS p, count(DISTINCT "sessionId") AS n FROM "AnalyticsEvent" WHERE ${w} AND type = 'pageview' GROUP BY 1 ORDER BY n DESC LIMIT 25`,
    ]);
    const all = n(paths[0]?.all_sessions);
    return {
        sessions: all,
        paths: paths.map((r) => ({ steps: String(r.path ?? '').split(' → '), more: n(r.longer) > 0 && n(r.longer) === n(r.sessions), sessions: n(r.sessions), played: n(r.played) })),
        pages: pages.map((r) => ({ page: String(r.p), sessions: n(r.n) })),
        next: next.map((r) => ({ page: String(r.name), sessions: n(r.n) })),
    };
}
