'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Button, Input, PageHeader, Panel, Spinner, api } from '@/components/ui';
import OpsSettings from '@/components/OpsSettings';

type Def = { label: string; unit: string; default: number; min: number; max: number };
type Res = { values: Record<string, number>; schema: Record<string, Def> };

const HELP: Record<string, string> = {
    analyticsRetentionDays: 'Pageviews and events older than this are deleted. Dashboards can only look back this far.',
    reportRetentionDays: 'Video server, sports source and language reports. The Inbox looks at the last 7 days.',
    roomIdleHours: 'Rooms with no activity for this long are marked closed.',
    notificationRetentionDays: 'Notifications users have already read.',
};

export default function GeneralSettings() {
    const qc = useQueryClient();
    const { data, isLoading } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api<Res>('/api/admin/settings') });
    const [draft, setDraft] = useState<Record<string, string>>({});
    useEffect(() => { if (data) setDraft(Object.fromEntries(Object.entries(data.values).map(([k, v]) => [k, String(v)]))); }, [data]);

    const save = useMutation({
        mutationFn: () => api<Res>('/api/admin/settings', { method: 'PATCH', json: Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, Number(v)])) }),
        onSuccess: (r) => { qc.setQueryData(['admin', 'settings'], (old: Res | undefined) => old && { ...old, values: r.values }); toast.success('Settings saved'); },
        onError: (e: Error) => toast.error(e.message),
    });

    const dirty = data && Object.entries(draft).some(([k, v]) => Number(v) !== data.values[k]);

    return (
        <>
            <PageHeader title="General" description="Retention, health checks, alerts and moderation." />
            {isLoading || !data ? <Spinner /> : (
                <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
                    <Panel title="Data retention" padded={false}>
                        <ul className="divide-y divide-line">
                            {Object.entries(data.schema).map(([k, def]) => (
                                <li key={k} className="flex flex-wrap items-center gap-4 px-4 py-3.5">
                                    <div className="min-w-[240px] flex-1">
                                        <label htmlFor={k} className="text-13 text-fg">{def.label}</label>
                                        <p className="mt-0.5 text-xs text-fg-4">{HELP[k]} Default {def.default} {def.unit}.</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Input id={k} type="number" min={def.min} max={def.max} value={draft[k] ?? ''} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} className="w-24 text-right tabular-nums" />
                                        <span className="w-10 text-xs text-fg-3">{def.unit}</span>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </Panel>
                    <div className="mt-4 flex justify-end gap-2">
                        {dirty && <Button type="button" variant="ghost" onClick={() => setDraft(Object.fromEntries(Object.entries(data.values).map(([k, v]) => [k, String(v)])))}>Discard</Button>}
                        <Button type="submit" variant="primary" disabled={!dirty} loading={save.isPending}>Save changes</Button>
                    </div>
                </form>
            )}
            <OpsSettings />
        </>
    );
}
