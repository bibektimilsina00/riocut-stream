import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { audit } from '@/lib/audit';
import { getOps, setOps, type HealthConfig, type ModerationConfig, type NotifyConfig } from '@/lib/ops';
import { notify } from '@/lib/notify';
import { buildDigest } from '@/lib/digest';
import { runHealthChecks } from '@/lib/health';

const mask = (v: string) => (v ? `••••${v.slice(-4)}` : '');

async function read() {
    const [health, n, moderation] = await Promise.all([getOps('admin.health'), getOps('admin.notify'), getOps('moderation')]);
    // Secrets never leave the server; the UI only sees whether they are set.
    return { health, moderation, notify: { ...n, telegramToken: mask(n.telegramToken), resendKey: mask(n.resendKey) } };
}

export async function GET() {
    const { error } = await requireAdminAuth();
    if (error) return error;
    return NextResponse.json(await read());
}

/** PUT { health?, notify?, moderation? } — partial. Masked secrets ("••••abcd") keep the stored value. */
export async function PUT(req: NextRequest) {
    const { error, session } = await requireAdminAuth();
    if (error) return error;
    const body = await req.json().catch(() => ({}));
    const changed: string[] = [];

    if (body.health) {
        const h: HealthConfig = { enabled: !!body.health.enabled, autoFailover: !!body.health.autoFailover };
        await setOps('admin.health', h, session.user.id);
        changed.push(`health checks ${h.enabled ? 'on' : 'off'}, auto-failover ${h.autoFailover ? 'on' : 'off'}`);
    }
    if (body.notify) {
        const cur = await getOps('admin.notify');
        const b = body.notify;
        const secret = (v: unknown, old: string) => (typeof v !== 'string' || v.startsWith('••••') ? old : v.trim());
        const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
        const n: NotifyConfig = {
            telegramToken: secret(b.telegramToken, cur.telegramToken), telegramChat: str(b.telegramChat, 64),
            resendKey: secret(b.resendKey, cur.resendKey), emailFrom: str(b.emailFrom), emailTo: str(b.emailTo, 500),
            alerts: !!b.alerts, digest: !!b.digest,
        };
        if (n.telegramToken && !/^\d+:[\w-]{20,}$/.test(n.telegramToken)) return NextResponse.json({ error: 'That doesn’t look like a Telegram bot token (123456:ABC…)' }, { status: 400 });
        if (n.emailTo && n.emailTo.split(',').some((e) => !/^\S+@\S+\.\S+$/.test(e.trim()))) return NextResponse.json({ error: 'Check the email addresses' }, { status: 400 });
        await setOps('admin.notify', n, session.user.id);
        changed.push('alert channels');
    }
    if (body.moderation) {
        const m = body.moderation;
        const words: string[] = (Array.isArray(m.bannedWords) ? m.bannedWords : String(m.bannedWords ?? '').split(/[\n,]/)).map((w: unknown) => String(w).trim().toLowerCase()).filter(Boolean);
        const mod: ModerationConfig = {
            holdFirst: ['off', 'guests', 'all'].includes(m.holdFirst) ? m.holdFirst : 'off',
            bannedWords: [...new Set(words)].slice(0, 500),
            hideAfterReports: Math.max(0, Math.min(50, Math.round(Number(m.hideAfterReports) || 0))),
        };
        await setOps('moderation', mod, session.user.id);
        changed.push(`moderation (hold first: ${mod.holdFirst}, ${mod.bannedWords.length} banned words, hide after ${mod.hideAfterReports || 'never'})`);
    }
    if (changed.length) await audit(session, 'settings.update', { type: 'setting' }, `Changed ${changed.join('; ')}`);
    return NextResponse.json(await read());
}

/** POST { action: 'test' | 'digest' | 'check' } — send a test message, send the digest now, or run health checks now. */
export async function POST(req: NextRequest) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const { action } = await req.json().catch(() => ({}));
    if (action === 'check') {
        const h = await getOps('admin.health');
        if (!h.enabled) return NextResponse.json({ error: 'Turn health checks on first' }, { status: 400 });
        return NextResponse.json(await runHealthChecks());
    }
    const msg = action === 'digest' ? await buildDigest() : { subject: 'Riocut test', text: 'Alerts from the Riocut admin will arrive here.' };
    const result = await notify(msg.subject, msg.text);
    if (!result.telegram && !result.email) return NextResponse.json({ error: 'Add a Telegram bot or an email sender first' }, { status: 400 });
    return NextResponse.json({ result, preview: msg });
}
