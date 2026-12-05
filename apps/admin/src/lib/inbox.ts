import { prisma } from '@riocut/db';
import { isDown } from './health';
import { anomalies } from './anomalies';

/**
 * Inbox = problems worth a look, computed from what viewers' players report:
 *  - video servers failing for many viewers (VideoProviderReport, last 7 days)
 *  - sports sources reported broken (SportsSourceReport, last 24 hours)
 *  - titles whose audio isn't in the language a server claims (TitleLanguageReport, last 30 days)
 *  - servers the automatic health check found down, unusual traffic changes,
 *    comments viewers reported, and comments held for review
 * Dismissing an item hides it until new reports arrive after the dismissal.
 */

export type InboxItem = {
    key: string;
    kind: 'video' | 'sports' | 'language' | 'health' | 'trend' | 'comment' | 'review';
    severity: 'high' | 'medium';
    title: string;
    detail: string;
    count: number;
    lastAt: string;
    target?: { type: 'videoProvider' | 'sportsProvider'; id: string; name: string; enabled: boolean };
    samples?: { label: string; href?: string; count: number }[];
    link?: { label: string; href: string };
    comment?: { type: 'match' | 'blog'; id: string; content: string; author: string; where: string };
};

const DAY = 864e5;
const MIN_VIDEO_FAILS = 10;
const VIDEO_FAIL_RATE = 0.4;
const MIN_SPORTS_REPORTS = 5;
const MIN_LANG_REPORTS = 3;

export async function getInbox(): Promise<InboxItem[]> {
    const dismissed = new Map((await prisma.inboxDismissal.findMany()).map((d) => [d.key, d.dismissedAt]));
    const after = (key: string, floor: Date) => {
        const d = dismissed.get(key);
        return d && d > floor ? d : floor;
    };
    const items: InboxItem[] = [];

    // ---------- video servers ----------
    const weekAgo = new Date(Date.now() - 7 * DAY);
    const providers = await prisma.videoProvider.findMany({ select: { id: true, slug: true, name: true, isEnabled: true } });
    await Promise.all(providers.map(async (p) => {
        const key = `vp:${p.slug}`;
        const since = after(key, weekAgo);
        const rows = await prisma.videoProviderReport.groupBy({ by: ['reason'], where: { providerSlug: p.slug, createdAt: { gt: since } }, _count: { _all: true }, _max: { createdAt: true } });
        const total = rows.reduce((a, r) => a + r._count._all, 0);
        const fails = rows.filter((r) => r.reason !== 'ok').reduce((a, r) => a + r._count._all, 0);
        if (fails < MIN_VIDEO_FAILS || fails / total < VIDEO_FAIL_RATE) return;
        const worst = await prisma.videoProviderReport.groupBy({
            by: ['mediaType', 'tmdbId'], where: { providerSlug: p.slug, reason: { not: 'ok' }, createdAt: { gt: since } },
            _count: { _all: true }, orderBy: { _count: { tmdbId: 'desc' } }, take: 5,
        });
        const rate = Math.round((fails / total) * 100);
        items.push({
            key, kind: 'video', severity: rate >= 70 ? 'high' : 'medium',
            title: `${p.name} fails for ${rate}% of viewers`,
            detail: `${fails} of ${total} plays failed or timed out${p.isEnabled ? '' : ' · already disabled'}`,
            count: fails,
            lastAt: rows.reduce((m, r) => (r._max.createdAt && r._max.createdAt > m ? r._max.createdAt : m), new Date(0)).toISOString(),
            target: { type: 'videoProvider', id: p.id, name: p.name, enabled: p.isEnabled },
            samples: worst.map((w) => ({ label: `${w.mediaType} ${w.tmdbId}`, href: `/admin/titles/${w.mediaType}/${w.tmdbId}`, count: w._count._all })),
        });
    }));

    // ---------- sports sources ----------
    const dayAgo = new Date(Date.now() - DAY);
    const sports = await prisma.sportsSourceReport.groupBy({
        by: ['providerName'], where: { createdAt: { gt: dayAgo } }, _count: { _all: true }, _max: { createdAt: true },
    });
    const configs = new Map((await prisma.sportsProviderConfig.findMany({ select: { id: true, name: true, isEnabled: true } })).map((c) => [c.name, c]));
    await Promise.all(sports.map(async (s) => {
        const key = `sp:${s.providerName}`;
        const since = after(key, dayAgo);
        const count = since > dayAgo ? await prisma.sportsSourceReport.count({ where: { providerName: s.providerName, createdAt: { gt: since } } }) : s._count._all;
        if (count < MIN_SPORTS_REPORTS) return;
        const [byReason, byMatch] = await Promise.all([
            prisma.sportsSourceReport.groupBy({ by: ['reason'], where: { providerName: s.providerName, createdAt: { gt: since } }, _count: { _all: true } }),
            prisma.sportsSourceReport.groupBy({ by: ['matchKey'], where: { providerName: s.providerName, createdAt: { gt: since } }, _count: { _all: true }, orderBy: { _count: { matchKey: 'desc' } }, take: 5 }),
        ]);
        const cfg = configs.get(s.providerName);
        const reasons = byReason.map((r) => `${r._count._all} ${r.reason === 'user-report' ? 'from viewers' : r.reason === 'auto-failed' ? 'failed to load' : r.reason}`).join(' · ');
        items.push({
            key, kind: 'sports', severity: count >= 25 ? 'high' : 'medium',
            title: `${s.providerName} streams reported broken ${count} times today`,
            detail: reasons,
            count, lastAt: (s._max.createdAt ?? new Date()).toISOString(),
            target: cfg ? { type: 'sportsProvider', id: cfg.id, name: cfg.name, enabled: cfg.isEnabled } : undefined,
            samples: byMatch.map((m) => ({ label: m.matchKey, href: `/admin/matches/${encodeURIComponent(m.matchKey)}`, count: m._count._all })),
        });
    }));

    // ---------- languages ----------
    const monthAgo = new Date(Date.now() - 30 * DAY);
    const langs = await prisma.titleLanguageReport.groupBy({
        by: ['mediaType', 'tmdbId', 'lang', 'providerSlug'], where: { heard: false, createdAt: { gt: monthAgo } },
        _count: { _all: true }, _max: { createdAt: true }, having: { tmdbId: { _count: { gte: MIN_LANG_REPORTS } } },
        orderBy: { _count: { tmdbId: 'desc' } }, take: 30,
    });
    for (const l of langs) {
        const key = `lang:${l.mediaType}:${l.tmdbId}:${l.lang}:${l.providerSlug}`;
        const d = dismissed.get(key);
        if (d && l._max.createdAt && l._max.createdAt <= d) continue;
        items.push({
            key, kind: 'language', severity: 'medium',
            title: `${l.lang.toUpperCase()} audio missing on ${l.providerSlug}`,
            detail: `${l._count._all} viewers said ${l.mediaType} ${l.tmdbId} wasn’t in ${l.lang.toUpperCase()}`,
            count: l._count._all, lastAt: (l._max.createdAt ?? new Date()).toISOString(),
            samples: [{ label: `${l.mediaType} ${l.tmdbId}`, href: `/admin/titles/${l.mediaType}/${l.tmdbId}`, count: l._count._all }],
        });
    }

    // ---------- automatic health checks ----------
    const [allVideo, allSports] = await Promise.all([
        prisma.videoProvider.findMany({ where: { isEnabled: true }, select: { id: true, slug: true, name: true, isDefault: true } }),
        prisma.sportsProviderConfig.findMany({ where: { isEnabled: true }, select: { id: true, name: true } }),
    ]);
    const targets = [
        ...allVideo.map((v) => ({ t: `vp:${v.slug}`, name: v.name, label: v.isDefault ? 'Default movie server' : 'Movie server', target: { type: 'videoProvider' as const, id: v.id, name: v.name, enabled: true } })),
        ...allSports.map((s) => ({ t: `sp:${s.name}`, name: s.name, label: 'Sports provider', target: { type: 'sportsProvider' as const, id: s.id, name: s.name, enabled: true } })),
    ];
    await Promise.all(targets.map(async (x) => {
        if (!(await isDown(x.t))) return;
        const key = `hc:${x.t}`;
        const lastUp = await prisma.healthCheck.findFirst({ where: { target: x.t, status: { not: 'offline' } }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
        const d = dismissed.get(key);
        if (d && (!lastUp || d > lastUp.createdAt)) return;
        const since = await prisma.healthCheck.findFirst({ where: { target: x.t, status: 'offline', ...(lastUp && { createdAt: { gt: lastUp.createdAt } }) }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } });
        items.push({
            key, kind: 'health', severity: 'high', title: `${x.name} is down`,
            detail: `${x.label} · not responding to the automatic check since ${since ? since.createdAt.toISOString().slice(11, 16) + ' UTC' : 'recently'}`,
            count: 1, lastAt: (since?.createdAt ?? new Date()).toISOString(), target: x.target,
        });
    }));

    // ---------- unusual changes ----------
    for (const a of await anomalies().catch(() => [])) {
        if (dismissed.has(a.key)) continue;
        items.push({ key: a.key, kind: 'trend', severity: a.severity, title: a.title, detail: a.detail, count: a.now, lastAt: new Date().toISOString(), link: { label: 'Open analytics', href: '/admin/analytics?range=7d' } });
    }

    // ---------- reported comments ----------
    const reported = await prisma.commentReport.groupBy({ by: ['type', 'commentId'], _count: { _all: true }, _max: { createdAt: true }, orderBy: { _count: { commentId: 'desc' } }, take: 30 });
    const [mc, bc] = await Promise.all([
        prisma.matchComment.findMany({ where: { id: { in: reported.filter((r) => r.type === 'match').map((r) => r.commentId) } }, select: { id: true, content: true, authorName: true, matchKey: true, status: true } }),
        prisma.blogComment.findMany({ where: { id: { in: reported.filter((r) => r.type === 'blog').map((r) => r.commentId) } }, select: { id: true, content: true, status: true, user: { select: { name: true } }, post: { select: { title: true } } } }),
    ]);
    const cById = new Map<string, { content: string; author: string; where: string; hidden: boolean }>([
        ...mc.map((c) => [`match:${c.id}`, { content: c.content, author: c.authorName, where: c.matchKey, hidden: c.status !== 'visible' }] as const),
        ...bc.map((c) => [`blog:${c.id}`, { content: c.content, author: c.user.name, where: c.post.title, hidden: c.status !== 'visible' }] as const),
    ]);
    for (const r of reported) {
        const c = cById.get(`${r.type}:${r.commentId}`);
        const key = `cr:${r.type}:${r.commentId}`;
        const d = dismissed.get(key);
        if (!c || (d && r._max.createdAt && r._max.createdAt <= d)) continue;
        const reasons = await prisma.commentReport.groupBy({ by: ['reason'], where: { type: r.type, commentId: r.commentId }, _count: { _all: true } });
        items.push({
            key, kind: 'comment', severity: r._count._all >= 3 ? 'high' : 'medium',
            title: `Comment reported ${r._count._all} time${r._count._all === 1 ? '' : 's'}${c.hidden ? ' · hidden until you decide' : ''}`,
            detail: reasons.map((x) => `${x._count._all} ${x.reason}`).join(' · '),
            count: r._count._all, lastAt: (r._max.createdAt ?? new Date()).toISOString(),
            comment: { type: r.type as 'match' | 'blog', id: r.commentId, content: c.content, author: c.author, where: c.where },
        });
    }

    // ---------- held for review ----------
    const [pm, pb] = await Promise.all([prisma.matchComment.count({ where: { status: 'pending' } }), prisma.blogComment.count({ where: { status: 'pending' } })]);
    if (pm + pb > 0)
        items.push({ key: 'review', kind: 'review', severity: 'medium', title: `${pm + pb} comment${pm + pb === 1 ? '' : 's'} waiting for review`, detail: [pm && `${pm} on matches`, pb && `${pb} on the blog`].filter(Boolean).join(' · '),
            count: pm + pb, lastAt: new Date().toISOString(), link: { label: 'Review', href: `/admin/comments?status=pending${pm ? '' : '&type=blog'}` } });

    return items.sort((a, b) => (a.severity === b.severity ? b.count - a.count : a.severity === 'high' ? -1 : 1));
}
