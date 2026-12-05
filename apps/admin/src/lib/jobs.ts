import { prisma } from '@riocut/db';
import { runAndRecordCleanup } from './cleanup';
import { runHealthChecks } from './health';
import { anomalies } from './anomalies';
import { sendDigest } from './digest';
import { notify } from './notify';
import { getOps, getStamp, setStamp } from './ops';

const MIN = 60_000, H = 60 * MIN, DAY = 24 * H;
const log = (name: string) => (r: unknown) => console.log(`[job:${name}]`, JSON.stringify(r));
const fail = (name: string) => (e: unknown) => console.error(`[job:${name}] failed`, e);

/** Push each unusual change to Telegram/email once. */
async function alertAnomalies() {
    const cfg = await getOps('admin.notify');
    if (!cfg.alerts) return { skipped: true };
    const found = await anomalies();
    const row = await prisma.appSetting.findUnique({ where: { key: 'admin.alertsSent' } });
    const sent: string[] = row ? JSON.parse(row.value) : [];
    const fresh = found.filter((a) => !sent.includes(a.key));
    if (fresh.length) await notify('Riocut: unusual change', fresh.map((a) => `${a.title}\n${a.detail}`).join('\n\n'), cfg);
    const keep = JSON.stringify([...fresh.map((a) => a.key), ...sent].slice(0, 100));
    await prisma.appSetting.upsert({ where: { key: 'admin.alertsSent' }, create: { key: 'admin.alertsSent', value: keep }, update: { value: keep } });
    return { found: found.length, sent: fresh.length };
}

/** Monday 09:00 (server time zone), once a week, survives restarts. */
async function maybeDigest() {
    const cfg = await getOps('admin.notify');
    const now = new Date();
    if (!cfg.digest || now.getDay() !== 1 || now.getHours() < 9) return { skipped: true };
    const last = await getStamp('admin.lastDigest');
    if (last && now.getTime() - last.getTime() < 6 * DAY) return { skipped: true };
    await setStamp('admin.lastDigest', now);
    const r = await sendDigest();
    return { subject: r.subject, result: r.result };
}

/**
 * In-process scheduler. The admin runs as one container, so each timer fires once.
 * ponytail: setInterval scheduler; move to a real queue if admin ever runs more than one instance.
 */
export function startJobs() {
    const g = globalThis as unknown as { __riocutJobs?: boolean };
    if (g.__riocutJobs) return; // dev hot reload re-runs register()
    g.__riocutJobs = true;
    const every = (name: string, ms: number, first: number, fn: () => Promise<unknown>) => {
        const run = () => fn().then(log(name), fail(name));
        setTimeout(run, first);
        setInterval(run, ms);
    };
    every('health', 5 * MIN, 30_000, runHealthChecks);
    every('alerts', H, 2 * MIN, alertAnomalies);
    every('digest', H, 3 * MIN, maybeDigest);
    every('cleanup', DAY, 5 * MIN, async () => {
        const r = await runAndRecordCleanup();
        const hc = await prisma.healthCheck.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 30 * DAY) } } });
        return { ...r, healthChecks: hc.count };
    });
}
