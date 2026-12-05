import { prisma } from '@riocut/db';
import { isPublicHttpsUrl } from './safe-url';
import { getOps, systemAudit } from './ops';
import { notify } from './notify';

export type Probe = { status: 'healthy' | 'degraded' | 'offline'; ms: number; httpStatus: number; url: string; err?: string };

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

async function probe(url: string, slowMs: number, timeoutMs: number): Promise<Probe> {
    if (!isPublicHttpsUrl(url)) return { status: 'offline', ms: 0, httpStatus: 0, url, err: 'Only public https addresses can be checked' };
    const t = performance.now();
    let httpStatus = 0, err: string | undefined;
    try {
        const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(timeoutMs), redirect: 'follow', cache: 'no-store' });
        httpStatus = res.status;
        res.body?.cancel();
    } catch (e) { err = (e as Error).message; }
    const ms = Math.round(performance.now() - t);
    const ok = httpStatus >= 200 && httpStatus < 400;
    return { status: ok ? (ms > slowMs ? 'degraded' : 'healthy') : httpStatus ? 'degraded' : 'offline', ms, httpStatus, url, err };
}

// ---------- movie servers: load the embed page for Fight Club (TMDB 550) ----------
export async function checkVideoProvider(id: string) {
    const p = await prisma.videoProvider.findUniqueOrThrow({ where: { id } });
    const r = await probe(p.movieTemplate.replace('{tmdbId}', '550'), 3000, 10_000);
    await record(`vp:${p.slug}`, r);
    const provider = await prisma.videoProvider.update({ where: { id }, data: { lastChecked: new Date(), lastResponseTime: r.ms, lastStatus: r.status } });
    return { probe: r, provider };
}

// ---------- sports providers: hit a cheap known endpoint per kind ----------
export const SPORTS_DEFAULT_URL: Record<string, string> = {
    sportsrc: 'https://api.sportsrc.org', ppv: 'https://api.ppv.st', streamed: 'https://streamed.pk',
    esportex: 'https://api.esportex.site', yono: 'https://yonotv-data.pages.dev', channels: 'https://live.msnetworks.net',
};
const SPORTS_PING: Record<string, string> = {
    sportsrc: '/?data=sports', ppv: '/api/streams', streamed: '/api/sports', esportex: '/api/streams', yono: '/api2.json', channels: '/ptv-sports/master.m3u8',
};

export async function checkSportsProvider(id: string) {
    const p = await prisma.sportsProviderConfig.findUniqueOrThrow({ where: { id } });
    const base = (p.baseUrl ?? SPORTS_DEFAULT_URL[p.kind] ?? '').replace(/\/$/, '');
    const r = base ? await probe(base + (SPORTS_PING[p.kind] ?? '/'), 3000, 8000) : { status: 'offline' as const, ms: 0, httpStatus: 0, url: '', err: 'No address configured' };
    await record(`sp:${p.name}`, r);
    const provider = await prisma.sportsProviderConfig.update({ where: { id }, data: { lastChecked: new Date(), lastResponseTime: r.ms, lastStatus: r.status } });
    return { probe: r, provider };
}

const record = (target: string, r: Probe) => prisma.healthCheck.create({ data: { target, status: r.status, ms: r.ms, httpStatus: r.httpStatus } });

/** Down = the last two automatic checks were both offline. */
export async function isDown(target: string) {
    const last = await prisma.healthCheck.findMany({ where: { target }, orderBy: { createdAt: 'desc' }, take: 2, select: { status: true } });
    return last.length === 2 && last.every((c) => c.status === 'offline');
}

/** Uptime per target over the window, as share of checks that weren't offline. */
export async function uptime(sinceMs = 24 * 36e5) {
    const rows = await prisma.healthCheck.groupBy({ by: ['target', 'status'], where: { createdAt: { gt: new Date(Date.now() - sinceMs) } }, _count: { _all: true } });
    const m = new Map<string, { up: number; total: number }>();
    for (const r of rows) {
        const e = m.get(r.target) ?? { up: 0, total: 0 };
        e.total += r._count._all;
        if (r.status !== 'offline') e.up += r._count._all;
        m.set(r.target, e);
    }
    return m;
}

/**
 * Every 5 minutes: check every enabled provider. When something goes down (or comes back) tell the
 * operator once; optionally move the movie default to the next healthy server.
 */
export async function runHealthChecks() {
    const cfg = await getOps('admin.health');
    if (!cfg.enabled) return { skipped: true };
    const [videos, sports] = await Promise.all([
        prisma.videoProvider.findMany({ where: { isEnabled: true }, orderBy: { sortOrder: 'asc' } }),
        prisma.sportsProviderConfig.findMany({ where: { isEnabled: true } }),
    ]);
    const before = new Map<string, boolean>();
    for (const t of [...videos.map((v) => `vp:${v.slug}`), ...sports.map((s) => `sp:${s.name}`)]) before.set(t, await isDown(t));

    await Promise.all([...videos.map((v) => checkVideoProvider(v.id).catch(() => null)), ...sports.map((s) => checkSportsProvider(s.id).catch(() => null))]);

    const changes: string[] = [];
    for (const v of videos) {
        const t = `vp:${v.slug}`, down = await isDown(t);
        if (down !== before.get(t)) changes.push(`${down ? '🔴' : '🟢'} Movie server ${v.name} is ${down ? 'down' : 'back up'}`);
        if (down && v.isDefault && cfg.autoFailover) {
            const next = await nextHealthy(videos.filter((x) => x.id !== v.id).map((x) => ({ id: x.id, slug: x.slug, name: x.name })));
            if (next) {
                await prisma.$transaction([
                    prisma.videoProvider.updateMany({ where: { isDefault: true }, data: { isDefault: false } }),
                    prisma.videoProvider.update({ where: { id: next.id }, data: { isDefault: true } }),
                ]);
                await systemAudit('provider.failover', { type: 'provider', id: next.id }, `${v.name} was down twice in a row, so ${next.name} became the default server`);
                changes.push(`↪ ${next.name} is now the default movie server`);
            }
        }
    }
    for (const s of sports) {
        const t = `sp:${s.name}`, down = await isDown(t);
        if (down !== before.get(t)) changes.push(`${down ? '🔴' : '🟢'} Sports provider ${s.name} is ${down ? 'down' : 'back up'}`);
    }
    if (changes.length && (await getOps('admin.notify')).alerts) await notify('Riocut health', changes.join('\n'));
    return { checked: videos.length + sports.length, changes };
}

async function nextHealthy(list: { id: string; slug: string; name: string }[]) {
    for (const x of list) {
        const last = await prisma.healthCheck.findFirst({ where: { target: `vp:${x.slug}` }, orderBy: { createdAt: 'desc' }, select: { status: true } });
        if (last?.status === 'healthy') return x;
    }
    return null;
}
