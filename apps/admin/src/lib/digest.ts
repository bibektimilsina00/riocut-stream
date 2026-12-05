import { prisma } from '@riocut/db';
import { content, kpis } from './analytics';
import { anomalies } from './anomalies';
import { getInbox } from './inbox';
import { notify } from './notify';

const DAY = 864e5;
const pct = (a: number, b: number) => (b ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)}%` : 'new');

/** The Monday summary: last 7 days vs the 7 before, top titles, problems still open. */
export async function buildDigest(now = new Date()) {
    const to = now, from = new Date(now.getTime() - 7 * DAY), prev = new Date(from.getTime() - 7 * DAY);
    const q = { from, to, tz: 'UTC', app: null, filters: {} };
    const [cur, old, c, users, oldUsers, inbox, odd] = await Promise.all([
        kpis(q), kpis(q, prev, from), content(q),
        prisma.user.count({ where: { createdAt: { gte: from } } }), prisma.user.count({ where: { createdAt: { gte: prev, lt: from } } }),
        getInbox(), anomalies(now),
    ]);
    const lines = [
        `Visitors ${cur.visitors.toLocaleString()} (${pct(cur.visitors, old.visitors)})`,
        `Plays ${cur.plays.toLocaleString()} (${pct(cur.plays, old.plays)})`,
        `Watch time ${Math.round(cur.watchHours).toLocaleString()} h (${pct(cur.watchHours, old.watchHours)})`,
        `New members ${users} (${pct(users, oldUsers)})`,
        '',
        'Most played:',
        ...c.titles.slice(0, 5).map((t, i) => `${i + 1}. ${t.title} (${t.plays})`),
    ];
    const problems = [...inbox.map((i) => i.title), ...odd.map((a) => a.title)];
    lines.push('', problems.length ? `Needs attention (${problems.length}):` : 'Nothing needs attention.', ...problems.slice(0, 8).map((p) => `• ${p}`));
    return { subject: `Riocut weekly: ${cur.visitors.toLocaleString()} visitors, ${cur.plays.toLocaleString()} plays`, text: lines.join('\n') };
}

export async function sendDigest() {
    const d = await buildDigest();
    return { ...d, result: await notify(d.subject, d.text) };
}
