import { getOps, type NotifyConfig } from './ops';

/**
 * Send a message to the operator over Telegram and/or email (Resend). Plain fetch, no SDKs.
 * Returns which channels worked; never throws.
 */
export async function notify(subject: string, text: string, cfg?: NotifyConfig): Promise<{ telegram?: string; email?: string }> {
    const c = cfg ?? (await getOps('admin.notify'));
    const out: { telegram?: string; email?: string } = {};
    if (c.telegramToken && c.telegramChat) {
        out.telegram = await fetch(`https://api.telegram.org/bot${encodeURIComponent(c.telegramToken)}/sendMessage`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000),
            body: JSON.stringify({ chat_id: c.telegramChat, text: `*${esc(subject)}*\n${esc(text)}`, parse_mode: 'MarkdownV2', disable_web_page_preview: true }),
        }).then(async (r) => (r.ok ? 'sent' : `failed: ${(await r.json().catch(() => ({}))).description ?? r.status}`), (e) => `failed: ${e.message}`);
    }
    if (c.resendKey && c.emailTo && c.emailFrom) {
        out.email = await fetch('https://api.resend.com/emails', {
            method: 'POST', headers: { Authorization: `Bearer ${c.resendKey}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000),
            body: JSON.stringify({ from: c.emailFrom, to: c.emailTo.split(',').map((s) => s.trim()).filter(Boolean), subject, text }),
        }).then(async (r) => (r.ok ? 'sent' : `failed: ${(await r.json().catch(() => ({}))).message ?? r.status}`), (e) => `failed: ${e.message}`);
    }
    return out;
}

const esc = (s: string) => s.replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, '\\$&');
