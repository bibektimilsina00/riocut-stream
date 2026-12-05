'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Activity, Mail, Send } from 'lucide-react';
import { Button, Field, Input, Panel, Select, Spinner, Switch, Textarea, api } from '@/components/ui';
import type { HealthConfig, ModerationConfig, NotifyConfig } from '@/lib/ops';

type Ops = { health: HealthConfig; notify: NotifyConfig; moderation: ModerationConfig };
type Draft = Ops & { words: string };
const KEY = ['admin', 'settings', 'ops'];

/** Health checks, alerts + weekly digest, and comment moderation (Settings → General). */
export default function OpsSettings() {
    const qc = useQueryClient();
    const { data } = useQuery({ queryKey: KEY, queryFn: () => api<Ops>('/api/admin/settings/ops') });
    const [d, setD] = useState<Draft | null>(null);
    useEffect(() => { if (data) setD({ ...data, words: data.moderation.bannedWords.join('\n') }); }, [data]);

    const save = useMutation({
        mutationFn: (part: Partial<Ops>) => api<Ops>('/api/admin/settings/ops', { method: 'PUT', json: part }),
        onSuccess: (r) => { qc.setQueryData(KEY, r); toast.success('Saved'); },
        onError: (e: Error) => toast.error(e.message),
    });
    const run = useMutation({
        mutationFn: (action: 'test' | 'digest' | 'check') => api<{ result?: Record<string, string>; checked?: number; changes?: string[] }>('/api/admin/settings/ops', { method: 'POST', json: { action } }),
        onSuccess: (r, action) => {
            if (action === 'check') return toast.success(`Checked ${r.checked} providers${r.changes?.length ? `: ${r.changes.join(', ')}` : '. No changes'}`);
            const parts = Object.entries(r.result ?? {}).map(([k, v]) => `${k === 'telegram' ? 'Telegram' : 'Email'} ${v}`);
            (parts.some((p) => p.includes('failed')) ? toast.error : toast.success)(parts.join(' · '));
        },
        onError: (e: Error) => toast.error(e.message),
    });
    if (!d || !data) return <Spinner />;
    const set = <K extends keyof Ops>(k: K, v: Partial<Ops[K]>) => setD({ ...d, [k]: { ...d[k], ...v } });
    const dirty = (k: keyof Ops) => JSON.stringify(k === 'moderation' ? { ...d.moderation, bannedWords: words(d.words) } : d[k]) !== JSON.stringify(data[k]);
    const footer = (k: keyof Ops, extra?: ReactNode) => (
        <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
            {extra}
            <Button variant="primary" size="sm" disabled={!dirty(k)} loading={save.isPending && save.variables && k in save.variables}
                onClick={() => save.mutate(k === 'moderation' ? { moderation: { ...d.moderation, bannedWords: words(d.words) } } : { [k]: d[k] })}>Save</Button>
        </div>
    );

    return (
        <div className="mt-6 space-y-6">
            <Panel title="Health checks" description="Every 5 minutes the admin loads each enabled movie server and sports provider. Two failed checks in a row = down, shown in the Inbox." padded={false}>
                <ul className="divide-y divide-line">
                    <Row label="Automatic health checks" hint="Turn off if you'd rather only test by hand."><Switch label="Automatic health checks" checked={d.health.enabled} onChange={(v) => set('health', { enabled: v })} /></Row>
                    <Row label="Switch the default movie server when it goes down" hint="Moves viewers to the highest healthy server in your list. Recorded in the audit log."><Switch label="Auto-failover" checked={d.health.autoFailover} disabled={!d.health.enabled} onChange={(v) => set('health', { autoFailover: v })} /></Row>
                </ul>
                {footer('health', <Button size="sm" variant="ghost" icon={<Activity className="h-3.5 w-3.5" />} loading={run.isPending && run.variables === 'check'} onClick={() => run.mutate('check')}>Check all now</Button>)}
            </Panel>

            <Panel title="Alerts and weekly digest" description="Where the admin messages you: a Telegram bot, email through Resend, or both." padded={false}>
                <div className="grid gap-4 px-4 py-4 md:grid-cols-2">
                    <Field label="Telegram bot token" hint={<>Create a bot with <a className="underline" href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">@BotFather</a>, then send it any message.</>}>
                        <Input value={d.notify.telegramToken} onChange={(e) => set('notify', { telegramToken: e.target.value })} placeholder="123456:ABC…" autoComplete="off" spellCheck={false} className="font-mono text-xs" />
                    </Field>
                    <Field label="Telegram chat ID" hint="Your user or group ID (ask @userinfobot).">
                        <Input value={d.notify.telegramChat} onChange={(e) => set('notify', { telegramChat: e.target.value })} placeholder="123456789" className="font-mono text-xs" />
                    </Field>
                    <Field label="Resend API key" hint={<>From <a className="underline" href="https://resend.com/api-keys" target="_blank" rel="noopener noreferrer">resend.com</a>. The sender domain must be verified there.</>}>
                        <Input value={d.notify.resendKey} onChange={(e) => set('notify', { resendKey: e.target.value })} placeholder="re_…" autoComplete="off" spellCheck={false} className="font-mono text-xs" />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="From"><Input value={d.notify.emailFrom} onChange={(e) => set('notify', { emailFrom: e.target.value })} placeholder="alerts@yourdomain" /></Field>
                        <Field label="To" hint="Comma separated."><Input value={d.notify.emailTo} onChange={(e) => set('notify', { emailTo: e.target.value })} placeholder="you@…" /></Field>
                    </div>
                </div>
                <ul className="divide-y divide-line border-t border-line">
                    <Row label="Alerts" hint="A server goes down or comes back, or traffic, plays or player failures change unusually."><Switch label="Alerts" checked={d.notify.alerts} onChange={(v) => set('notify', { alerts: v })} /></Row>
                    <Row label="Weekly digest" hint="Mondays at 9:00 (server time): visitors, plays, top titles and anything still open."><Switch label="Weekly digest" checked={d.notify.digest} onChange={(v) => set('notify', { digest: v })} /></Row>
                </ul>
                {footer('notify', <>
                    <Button size="sm" variant="ghost" icon={<Send className="h-3.5 w-3.5" />} disabled={dirty('notify')} loading={run.isPending && run.variables === 'test'} onClick={() => run.mutate('test')}>Send test</Button>
                    <Button size="sm" variant="ghost" icon={<Mail className="h-3.5 w-3.5" />} disabled={dirty('notify')} loading={run.isPending && run.variables === 'digest'} onClick={() => run.mutate('digest')}>Send digest now</Button>
                </>)}
            </Panel>

            <Panel title="Comment moderation" description="Applies to match chat and blog comments. Held and reported comments wait in Comments and the Inbox." padded={false}>
                <ul className="divide-y divide-line">
                    <Row label="Hold first comment for review" hint="An author's first comment waits for your approval; after that they post freely.">
                        <Select value={d.moderation.holdFirst} onChange={(e) => set('moderation', { holdFirst: e.target.value as ModerationConfig['holdFirst'] })} className="w-auto" aria-label="Hold first comment">
                            <option value="off">Off</option><option value="guests">Anonymous guests only</option><option value="all">Everyone</option>
                        </Select>
                    </Row>
                    <Row label="Hide after reports" hint="Hidden until you approve or delete it. 0 = never hide automatically.">
                        <div className="flex items-center gap-2"><Input type="number" min={0} max={50} value={d.moderation.hideAfterReports} onChange={(e) => set('moderation', { hideAfterReports: Number(e.target.value) })} className="w-20 text-right tabular-nums" /><span className="w-14 text-xs text-fg-3">reports</span></div>
                    </Row>
                </ul>
                <div className="border-t border-line px-4 py-4">
                    <Field label="Banned words" hint="One per line. Whole words, any case. A comment containing one is held for review instead of posted. Common swear words are already masked automatically.">
                        <Textarea value={d.words} onChange={(e) => setD({ ...d, words: e.target.value })} rows={4} placeholder={'casino\ntelegram.me'} className="font-mono text-xs" />
                    </Field>
                </div>
                {footer('moderation')}
            </Panel>
        </div>
    );
}

const words = (s: string) => [...new Set(s.split(/[\n,]/).map((w) => w.trim().toLowerCase()).filter(Boolean))];

function Row({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
    return (
        <li className="flex flex-wrap items-center gap-4 px-4 py-3.5">
            <div className="min-w-[240px] flex-1"><p className="text-13 text-fg">{label}</p><p className="mt-0.5 text-xs text-fg-4">{hint}</p></div>
            {children}
        </li>
    );
}
