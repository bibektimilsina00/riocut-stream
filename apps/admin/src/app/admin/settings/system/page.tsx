'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { RefreshCw, Trash2 } from 'lucide-react';
import { Badge, Button, PageHeader, Panel, Spinner, Stat, Table, api, timeAgo } from '@/components/ui';

type Sys = {
    db: { ok: boolean; ms: number }; dbSize: number;
    tables: { table: string; rows: number; bytes: number }[];
    sites: { name: string; url: string; ok: boolean; status: number; ms: number; error?: string }[];
    tmdb: { hasKey: boolean } | null;
    cleanup: { at: string; by: string | null; result: Record<string, number> } | null;
    runtime: { node: string; env: string; uptimeSec: number; memoryMb: number; version: string | null };
};

const bytes = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(0)} MB` : `${Math.round(b / 1e3)} KB`);
const uptime = (s: number) => (s > 86400 ? `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h` : s > 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 60)}m`);
const LABEL: Record<string, string> = { analytics: 'analytics events', videoReports: 'video reports', sportsReports: 'sports reports', langReports: 'language reports', viewers: 'stale viewers', roomsClosed: 'rooms closed', notifications: 'notifications', announcementsExpired: 'announcements expired', dismissals: 'old inbox dismissals' };

export default function SystemStatus() {
    const qc = useQueryClient();
    const { data, isFetching, refetch } = useQuery({ queryKey: ['admin', 'system'], queryFn: () => api<Sys>('/api/admin/settings/system'), refetchInterval: 60_000 });
    const clean = useMutation({
        mutationFn: () => api<Record<string, number>>('/api/admin/settings/cleanup', { method: 'POST' }),
        onSuccess: (r) => { const n = Object.entries(r).filter(([k]) => k !== 'ms').reduce((a, [, v]) => a + v, 0); toast.success(n ? `Cleaned up ${n.toLocaleString()} rows` : 'Nothing to clean up'); qc.invalidateQueries({ queryKey: ['admin', 'system'] }); },
        onError: (e: Error) => toast.error(e.message),
    });

    return (
        <>
            <PageHeader title="System status" description="Live checks, refreshed every minute."
                actions={<Button icon={<RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />} onClick={() => refetch()}>Refresh</Button>} />
            {!data ? <Spinner /> : (
                <div className="space-y-5">
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <Stat label="Database" value={data.db.ok ? <span className="text-emerald-300">Up</span> : <span className="text-red-300">Down</span>} sub={`${data.db.ms} ms · ${bytes(data.dbSize)}`} />
                        <Stat label="Sites up" value={`${data.sites.filter((s) => s.ok).length} / ${data.sites.length}`} />
                        <Stat label="Admin uptime" value={uptime(data.runtime.uptimeSec)} sub={`${data.runtime.memoryMb} MB memory`} />
                        <Stat label="Runtime" value={<span className="text-base">Node {data.runtime.node.replace('v', '')}</span>} sub={`${data.runtime.env}${data.runtime.version ? ` · ${data.runtime.version}` : ''}`} />
                    </div>

                    <Panel title="Sites" description="Each site’s /api/health, which also checks its database connection." padded={false}>
                        <ul className="divide-y divide-line">
                            {data.sites.map((s) => (
                                <li key={s.name} className="flex items-center gap-3 px-4 py-2.5 text-13">
                                    <span className={`h-2 w-2 rounded-full ${s.ok ? 'bg-emerald-400' : 'bg-red-400'}`} />
                                    <span className="w-20 text-fg">{s.name}</span>
                                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="truncate text-fg-3 hover:text-fg">{s.url.replace(/^https?:\/\//, '')}</a>
                                    <span className="ml-auto tabular-nums text-fg-3">{s.ok ? `${s.ms} ms` : s.error ?? `HTTP ${s.status}`}</span>
                                </li>
                            ))}
                        </ul>
                    </Panel>

                    <Panel title="Data cleanup" description={data.cleanup ? `Last run ${timeAgo(data.cleanup.at)}${data.cleanup.by ? ` by ${data.cleanup.by}` : ' (scheduled)'}` : 'Runs daily. Not run yet.'}
                        actions={<Button size="sm" icon={<Trash2 className="h-3.5 w-3.5" />} loading={clean.isPending} onClick={() => clean.mutate()}>Run now</Button>}>
                        {data.cleanup ? (
                            <div className="flex flex-wrap gap-1.5">
                                {Object.entries(data.cleanup.result).filter(([k]) => k !== 'ms').map(([k, v]) => <Badge key={k} tone={v ? 'accent' : 'gray'}>{v.toLocaleString()} {LABEL[k] ?? k}</Badge>)}
                            </div>
                        ) : <p className="text-13 text-fg-3">Retention is set in Settings → General.</p>}
                    </Panel>

                    <div>
                        <h2 className="mb-2 text-13 font-medium text-fg">Largest tables</h2>
                        <Table head={['Table', 'Rows (estimate)', 'Size']}>
                            {data.tables.map((t) => (
                                <tr key={t.table}><td className="font-mono text-xs text-fg-2">{t.table}</td><td className="tabular-nums text-fg-3">{t.rows.toLocaleString()}</td><td className="tabular-nums text-fg-3">{bytes(t.bytes)}</td></tr>
                            ))}
                        </Table>
                    </div>
                </div>
            )}
        </>
    );
}
