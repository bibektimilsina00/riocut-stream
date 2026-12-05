import { prisma } from '@riocut/db';
import { getActiveTmdbKey } from '@riocut/services';
import { matchTitles } from './match-titles';

const DAY = 864e5;
const n = (v: unknown) => Number(v ?? 0);
type Day = { t: string; plays: number; viewers: number };

/** Daily plays/viewers for the last `days` days (UTC), zero-filled. */
async function daily(whereSql: ReturnType<typeof sql>, days: number): Promise<Day[]> {
    const from = new Date(Date.now() - days * DAY);
    const rows = await prisma.$queryRawUnsafe<{ d: string; plays: bigint; viewers: bigint }[]>(
        `SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS d, count(DISTINCT "sessionId") AS plays, count(DISTINCT "visitorId") AS viewers
         FROM "AnalyticsEvent" WHERE type = 'event' AND name = 'play' AND "createdAt" >= $1 AND ${whereSql.text} GROUP BY 1`,
        from, ...whereSql.values,
    );
    const m = new Map(rows.map((r) => [r.d, r]));
    return Array.from({ length: days }, (_, i) => {
        const d = new Date(from.getTime() + (i + 1) * DAY).toISOString().slice(0, 10);
        const r = m.get(d);
        return { t: d, plays: n(r?.plays), viewers: n(r?.viewers) };
    });
}
// tiny positional-SQL helper for the shared daily() query ($2, $3… after $1 = from)
const sql = (text: string, ...values: unknown[]) => ({ text, values });

export async function titleDetail(type: 'movie' | 'tv', id: number) {
    const since = new Date(Date.now() - 30 * DAY);
    const key = await getActiveTmdbKey();
    const [tmdb, series, servers, langs, countries, posts, takedown, totals] = await Promise.all([
        key ? fetch(`https://api.themoviedb.org/3/${type}/${id}?api_key=${key}`, { signal: AbortSignal.timeout(8000), next: { revalidate: 3600 } }).then((r) => (r.ok ? r.json() : null)).catch(() => null) : null,
        daily(sql(`props->>'type' = $2 AND props->>'tmdbId' = $3`, type, String(id)), 30),
        prisma.videoProviderReport.groupBy({ by: ['providerSlug', 'reason'], where: { mediaType: type, tmdbId: id, createdAt: { gte: since } }, _count: { _all: true } }),
        prisma.titleLanguageReport.groupBy({ by: ['lang', 'providerSlug', 'heard'], where: { mediaType: type, tmdbId: id, createdAt: { gte: since } }, _count: { _all: true } }),
        prisma.videoProviderReport.groupBy({ by: ['country'], where: { mediaType: type, tmdbId: id, createdAt: { gte: since } }, _count: { _all: true }, orderBy: { _count: { country: 'desc' } }, take: 8 }),
        prisma.blogPost.findMany({ where: { mediaId: id, mediaType: type }, select: { id: true, title: true, status: true, viewCount: true } }),
        prisma.takedown.findUnique({ where: { kind_ref: { kind: type, ref: String(id) } } }),
        prisma.$queryRaw<{ plays: bigint; viewers: bigint; watch_ms: bigint }[]>`
            SELECT count(DISTINCT "sessionId") FILTER (WHERE type = 'event' AND name = 'play') AS plays,
                   count(DISTINCT "visitorId") FILTER (WHERE type = 'event' AND name = 'play') AS viewers,
                   coalesce(sum(duration) FILTER (WHERE type = 'pageview' AND path = ${`/${type}/${id}/watch`}), 0) AS watch_ms
            FROM "AnalyticsEvent" WHERE "createdAt" >= ${since} AND (path = ${`/${type}/${id}/watch`} OR (props->>'type' = ${type} AND props->>'tmdbId' = ${String(id)}))`,
    ]);
    const names = new Map((await prisma.videoProvider.findMany({ select: { slug: true, name: true } })).map((p) => [p.slug, p.name]));
    const byServer = new Map<string, { slug: string; name: string; ok: number; failed: number }>();
    for (const r of servers) {
        const e = byServer.get(r.providerSlug) ?? { slug: r.providerSlug, name: names.get(r.providerSlug) ?? r.providerSlug, ok: 0, failed: 0 };
        if (r.reason === 'ok') e.ok += r._count._all; else e.failed += r._count._all;
        byServer.set(r.providerSlug, e);
    }
    const t = totals[0];
    return {
        type, id,
        title: tmdb?.title ?? tmdb?.name ?? (await prisma.analyticsEvent.findFirst({ where: { name: 'play', props: { path: ['tmdbId'], equals: id } }, select: { props: true } }).then((e) => (e?.props as { title?: string } | null)?.title).catch(() => null)) ?? `TMDB ${id}`,
        year: String(tmdb?.release_date ?? tmdb?.first_air_date ?? '').slice(0, 4), overview: tmdb?.overview ?? null, poster: tmdb?.poster_path ?? null,
        totals: { plays: n(t?.plays), viewers: n(t?.viewers), watchHours: n(t?.watch_ms) / 36e5 },
        series,
        servers: [...byServer.values()].sort((a, b) => b.ok + b.failed - (a.ok + a.failed)),
        languages: langs.map((l) => ({ lang: l.lang, server: names.get(l.providerSlug) ?? l.providerSlug, heard: l.heard, count: l._count._all })),
        countries: countries.map((c) => ({ country: c.country, count: c._count._all })),
        posts, takedown,
    };
}

export async function matchDetail(matchKey: string) {
    const since = new Date(Date.now() - 30 * DAY);
    const path = `/match/${matchKey.replace(':', '/')}`;
    const [titles, series, watching, reports, byReason, comments, commentCount, takedown, totals] = await Promise.all([
        matchTitles([matchKey]),
        daily(sql(`props->>'match' = $2`, matchKey), 14),
        prisma.liveViewer.count({ where: { matchKey, lastSeen: { gte: new Date(Date.now() - 60_000) } } }),
        prisma.sportsSourceReport.groupBy({ by: ['providerName'], where: { matchKey, createdAt: { gte: since } }, _count: { _all: true }, orderBy: { _count: { providerName: 'desc' } } }),
        prisma.sportsSourceReport.groupBy({ by: ['reason'], where: { matchKey, createdAt: { gte: since } }, _count: { _all: true } }),
        prisma.matchComment.findMany({ where: { matchKey }, orderBy: { createdAt: 'desc' }, take: 10, select: { id: true, content: true, authorName: true, isGuest: true, status: true, createdAt: true } }),
        prisma.matchComment.count({ where: { matchKey } }),
        prisma.takedown.findUnique({ where: { kind_ref: { kind: 'match', ref: matchKey } } }),
        prisma.$queryRaw<{ views: bigint; visitors: bigint; plays: bigint }[]>`
            SELECT count(*) FILTER (WHERE type = 'pageview' AND path = ${path}) AS views,
                   count(DISTINCT "visitorId") AS visitors,
                   count(DISTINCT "sessionId") FILTER (WHERE type = 'event' AND name = 'play') AS plays
            FROM "AnalyticsEvent" WHERE "createdAt" >= ${since} AND (path = ${path} OR props->>'match' = ${matchKey})`,
    ]);
    const t = totals[0];
    return {
        matchKey, path, title: titles.get(matchKey) ?? matchKey, watching,
        totals: { views: n(t?.views), visitors: n(t?.visitors), plays: n(t?.plays), comments: commentCount },
        series,
        reports: reports.map((r) => ({ provider: r.providerName, count: r._count._all })),
        reasons: byReason.map((r) => ({ reason: r.reason, count: r._count._all })),
        comments, takedown,
    };
}
