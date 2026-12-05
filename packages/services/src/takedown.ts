import { prisma } from '@riocut/db';

/**
 * Titles and matches hidden from the sites (Admin → Takedowns). Keys: `movie:550`, `tv:1399`,
 * `match:football:abc123`. Cached for 30 seconds per process, so a takedown applies within 30s.
 */
let cache: { at: number; keys: Set<string> } | null = null;

export async function blockedKeys(): Promise<Set<string>> {
    if (cache && Date.now() - cache.at < 30_000) return cache.keys;
    try {
        const rows = await prisma.takedown.findMany({ select: { kind: true, ref: true } });
        cache = { at: Date.now(), keys: new Set(rows.map((r) => `${r.kind}:${r.ref}`)) };
    } catch {
        cache = { at: Date.now(), keys: cache?.keys ?? new Set() }; // DB hiccup: keep the last list
    }
    return cache.keys;
}

/** The takedown key a site path points at, if any: /movie/550, /tv/1399/watch, /match/football/abc. */
export function keyForPath(pathname: string): string | null {
    const m = pathname.match(/^\/(movie|tv)\/(\d+)(?:\/|$)/);
    if (m) return `${m[1]}:${m[2]}`;
    const s = pathname.match(/^\/match\/([^/]+)\/([^/]+)/);
    return s ? `match:${decodeURIComponent(s[1])}:${decodeURIComponent(s[2])}` : null;
}

/** Drop blocked titles from a TMDB list response (`results` arrays). `path` is the TMDB path asked for. */
export function stripBlocked<T>(path: string, json: T, keys: Set<string>): T {
    if (!keys.size || !json || typeof json !== 'object') return json;
    const fallback = path.startsWith('tv') || path.includes('/tv') ? 'tv' : path.startsWith('movie') || path.includes('/movie') ? 'movie' : null;
    const clean = (list: unknown) =>
        Array.isArray(list)
            ? list.filter((x: { id?: number; media_type?: string }) => {
                const t = x?.media_type ?? fallback;
                return !(t && x?.id && keys.has(`${t}:${x.id}`));
            })
            : list;
    const o = json as Record<string, unknown>;
    const out: Record<string, unknown> = { ...o, results: clean(o.results) };
    // detail responses embed lists too
    for (const k of ['recommendations', 'similar']) {
        const sub = o[k] as { results?: unknown } | undefined;
        if (sub?.results) out[k] = { ...sub, results: clean(sub.results) };
    }
    return out as T;
}

/** A minimal page for a taken-down title (HTTP 451). Self-contained so every site can serve it from middleware. */
export function takedownPage(home: string): Response {
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Not available</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b0c;color:#e5e5e5;font:15px/1.5 system-ui,sans-serif}main{max-width:420px;padding:24px;text-align:center}h1{font-size:20px;margin:0 0 8px}p{color:#9a9aa0;margin:0 0 20px}a{display:inline-block;padding:8px 16px;border-radius:8px;background:#2dd4bf;color:#042f2e;text-decoration:none;font-weight:600}</style></head>
<body><main><h1>This isn’t available</h1><p>It has been removed from Riocut.</p><a href="${home}">Go to the home page</a></main></body></html>`;
    return new Response(html, { status: 451, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
