import { prisma } from '@riocut/db';

/**
 * Unusual changes: the last 24 hours vs the same 24 hours on each of the previous 4 weeks
 * (so weekday patterns don't trigger it). Computed on read, nothing stored.
 */
export type Anomaly = { key: string; metric: string; title: string; detail: string; severity: 'high' | 'medium'; now: number; usual: number };

const H = 36e5, WEEK = 7 * 24 * H;
const MIN_BASE = 50; // ignore metrics too small to judge

async function window(from: Date, to: Date) {
    const [r] = await prisma.$queryRaw<{ visitors: bigint; plays: bigint }[]>`
        SELECT count(DISTINCT "visitorId") AS visitors, count(*) FILTER (WHERE type = 'event' AND name = 'play') AS plays
        FROM "AnalyticsEvent" WHERE "createdAt" >= ${from} AND "createdAt" < ${to}`;
    const [reports, fails, signups] = await Promise.all([
        prisma.videoProviderReport.count({ where: { createdAt: { gte: from, lt: to } } }),
        prisma.videoProviderReport.count({ where: { createdAt: { gte: from, lt: to }, reason: { not: 'ok' } } }),
        prisma.user.count({ where: { createdAt: { gte: from, lt: to } } }),
    ]);
    return { visitors: Number(r.visitors), plays: Number(r.plays), reports, fails, signups };
}

export async function anomalies(now = new Date()): Promise<Anomaly[]> {
    const to = new Date(Math.floor(now.getTime() / H) * H); // whole hours, so the key is stable within an hour
    const from = new Date(to.getTime() - 24 * H);
    const [cur, ...past] = await Promise.all([0, 1, 2, 3, 4].map((k) => window(new Date(from.getTime() - k * WEEK), new Date(to.getTime() - k * WEEK))));
    const avg = (f: (w: typeof cur) => number) => past.reduce((a, w) => a + f(w), 0) / past.length;
    const day = to.toISOString().slice(0, 10);
    const out: Anomaly[] = [];

    for (const [metric, label] of [['visitors', 'Visitors'], ['plays', 'Plays']] as const) {
        const usual = avg((w) => w[metric]), v = cur[metric];
        if (usual < MIN_BASE) continue;
        const change = (v - usual) / usual;
        if (change <= -0.4) out.push({ key: `an:${metric}:drop:${day}`, metric, severity: change <= -0.6 ? 'high' : 'medium', now: v, usual: Math.round(usual),
            title: `${label} down ${Math.round(-change * 100)}% vs usual`, detail: `${v.toLocaleString()} in the last 24 hours; usually ${Math.round(usual).toLocaleString()} at this time of week` });
        if (change >= 1) out.push({ key: `an:${metric}:spike:${day}`, metric, severity: 'medium', now: v, usual: Math.round(usual),
            title: `${label} up ${Math.round(change * 100)}% vs usual`, detail: `${v.toLocaleString()} in the last 24 hours; usually ${Math.round(usual).toLocaleString()}. Check Sources for where it came from` });
    }
    const rate = (w: typeof cur) => (w.reports ? w.fails / w.reports : 0);
    const usualRate = avg(rate);
    if (cur.reports >= 30 && avg((w) => w.reports) >= 30 && rate(cur) >= 0.2 && rate(cur) >= usualRate * 2)
        out.push({ key: `an:failures:${day}`, metric: 'failures', severity: 'high', now: Math.round(rate(cur) * 100), usual: Math.round(usualRate * 100),
            title: `Player failures ${usualRate ? `${(rate(cur) / usualRate).toFixed(1)}×` : 'well above'} usual`, detail: `${Math.round(rate(cur) * 100)}% of plays failed in the last 24 hours; usually ${Math.round(usualRate * 100)}%` });
    return out;
}

/** Notes for the charts: manual annotations + notable admin/system actions from the audit log. */
export async function annotations(from: Date, to: Date) {
    const [notes, log, hidden] = await Promise.all([
        prisma.annotation.findMany({ where: { at: { gte: from, lt: to } }, orderBy: { at: 'asc' } }),
        prisma.adminAuditLog.findMany({
            where: { createdAt: { gte: from, lt: to }, OR: ['provider.', 'sports.provider.', 'takedown.', 'post.publish', 'announcement.create', 'settings.update'].map((a) => ({ action: { startsWith: a } })),
                NOT: { action: { in: ['provider.test', 'provider.reorder', 'sports.provider.reorder'] } } },
            orderBy: { createdAt: 'asc' }, take: 200, select: { id: true, createdAt: true, summary: true, actorEmail: true },
        }),
        hiddenNotes(),
    ]);
    return [
        ...notes.map((n) => ({ id: n.id, at: n.at.toISOString(), text: n.text, by: n.createdBy, auto: false })),
        ...log.filter((l) => !hidden.has(l.id)).map((l) => ({ id: `log:${l.id}`, at: l.createdAt.toISOString(), text: l.summary, by: l.actorEmail, auto: true })),
    ].sort((a, b) => a.at.localeCompare(b.at));
}


/** Automatic notes the admin removed from the charts (audit log ids). The audit log itself is untouched. */
const HIDDEN_KEY = 'admin.hiddenNotes';
export async function hiddenNotes(): Promise<Set<string>> {
    const row = await prisma.appSetting.findUnique({ where: { key: HIDDEN_KEY } });
    try { return new Set(row ? JSON.parse(row.value) : []); } catch { return new Set(); }
}
export async function hideNote(logId: string) {
    const ids = [...(await hiddenNotes()), logId].slice(-1000); // ponytail: capped list in AppSetting; a table if this ever matters
    const value = JSON.stringify(ids);
    await prisma.appSetting.upsert({ where: { key: HIDDEN_KEY }, create: { key: HIDDEN_KEY, value }, update: { value } });
}
