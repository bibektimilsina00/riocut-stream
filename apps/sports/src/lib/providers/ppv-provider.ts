import type { Match, MatchDetail, MatchSource, SportCategory } from '../sportsrc';
import type { SportsProvider } from './base';

/**
 * ppv.st provider. One endpoint lists every sport with real competition tags
 * ("Premier League"), per-stream viewer counts and direct embeds (plus lower
 * quality substreams). esportex re-wraps the same events but drops the league,
 * so this is also what lets EPL/La Liga/etc. rank and group properly.
 */

const BASE_URL = 'https://api.ppv.st';
const CACHE_MS = 30_000;

type RawSub = { uri_name: string; iframe: string; source_tag?: string };
type RawStream = {
    name: string;
    tag?: string;
    poster?: string | null;
    uri_name: string;
    starts_at: number; // unix seconds
    ends_at: number;
    always_live?: number;
    iframe: string;
    viewers?: string | number;
    substreams?: RawSub[];
};
type RawPayload = { streams?: Array<{ category: string; streams: RawStream[] }> };

// ppv category → app category. Unmapped ones pass through slugified.
const CATEGORY: Record<string, string> = {
    Football: 'football',
    Basketball: 'basketball',
    'American Football': 'american-football',
    'Australian Football': 'afl',
    Baseball: 'baseball',
    Cricket: 'cricket',
    Darts: 'darts',
    'Ice Hockey': 'hockey',
    Motorsports: 'motor-sports',
    Rugby: 'rugby',
    Tennis: 'tennis',
    'Combat Sports': 'fight',
    Wrestling: 'fight',
    Boxing: 'fight',
    Miscellaneous: 'other',
};

const slug = (c: string) => CATEGORY[c] ?? c.toLowerCase().replace(/\s+/g, '-');
// "/" would break the /match/<cat>/<id> route.
const toId = (uri: string) => uri.replace(/\//g, '~');

function teams(name: string) {
    const vs = name.split(/\s+vs\.?\s+/i);
    if (vs.length >= 2) return { home: { name: vs[0].trim(), badge: null }, away: { name: vs.slice(1).join(' vs ').trim(), badge: null } };
    const at = name.split(/\s+at\s+/i); // US style "Away at Home"
    if (at.length === 2) return { home: { name: at[1].trim(), badge: null }, away: { name: at[0].trim(), badge: null } };
    return { home: { name: name.trim(), badge: null }, away: { name: '', badge: null } };
}

export class PpvProvider implements SportsProvider {
    readonly name: string;
    private base: string;
    private cache: { at: number; payload: RawPayload } | null = null;

    constructor(baseURL: string = BASE_URL, name: string = 'ppv') {
        this.base = baseURL.replace(/\/$/, '');
        this.name = name;
    }

    private async payload(): Promise<RawPayload> {
        const now = Date.now();
        if (this.cache && now - this.cache.at < CACHE_MS) return this.cache.payload;
        const res = await fetch(`${this.base}/api/streams`, { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error(`ppv ${res.status}`);
        const payload = (await res.json()) as RawPayload;
        this.cache = { at: now, payload };
        return payload;
    }

    /** Dated events only: 24/7 channels have placeholder times (the channels provider covers those). */
    private async events(): Promise<Array<{ category: string; s: RawStream }>> {
        const p = await this.payload();
        const out: Array<{ category: string; s: RawStream }> = [];
        for (const c of p.streams ?? []) {
            for (const s of c.streams ?? []) {
                if (s.always_live || !s.starts_at || !s.uri_name || !s.name) continue;
                out.push({ category: slug(c.category), s });
            }
        }
        return out;
    }

    private toMatch(category: string, s: RawStream): Match {
        return {
            id: toId(s.uri_name),
            title: s.name,
            category,
            date: s.starts_at * 1000,
            popular: false,
            poster: s.poster ?? null,
            teams: teams(s.name),
            provider: this.name,
            league: s.tag,
            endDate: s.ends_at > s.starts_at ? s.ends_at * 1000 : undefined,
        };
    }

    async getSports(): Promise<SportCategory[]> {
        const cats = new Set((await this.events()).map((e) => e.category));
        return [...cats].map((c) => ({ id: c, name: c.charAt(0).toUpperCase() + c.slice(1).replace(/-/g, ' '), category: c }));
    }

    async getMatches(category: string): Promise<Match[]> {
        const all = category === 'live' || category === 'all';
        return (await this.events()).filter((e) => all || e.category === category).map((e) => this.toMatch(e.category, e.s));
    }

    async getMatchDetail(category: string, id: string): Promise<MatchDetail | null> {
        const hit = (await this.events()).find((e) => toId(e.s.uri_name) === id);
        if (!hit) return null;
        const { s } = hit;
        const viewers = Number(s.viewers) || undefined;
        const embeds = [{ url: s.iframe, hd: true }, ...(s.substreams ?? []).map((x) => ({ url: x.iframe, hd: false }))];
        const sources: MatchSource[] = embeds.map((e, i) => ({
            id: `${toId(s.uri_name)}-${i}`,
            streamNo: i + 1,
            language: 'English',
            hd: e.hd,
            embedUrl: e.url,
            viewers: i === 0 ? viewers : undefined,
            provider: this.name,
        }));
        return { ...this.toMatch(hit.category, s), sources };
    }
}
