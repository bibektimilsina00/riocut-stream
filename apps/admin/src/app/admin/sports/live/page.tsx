'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Copy, ExternalLink, Info, MessageSquare, Radio } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'react-toastify';
import { ActionMenu, EmptyState, PageHeader, Panel, Spinner, Stat, api } from '@/components/ui';
import { Tabs, countryName, flag } from '@/components/admin/analytics/parts';

type Res = {
    live: { matchKey: string; viewers: number; title: string | null }[];
    watching: number;
    reports: {
        window: string; total: number;
        byProvider: { name: string; count: number }[];
        byReason: { reason: string; count: number }[];
        byMatch: { matchKey: string; title: string | null; count: number }[];
        byCountry: { country: string; count: number }[];
    };
};
type Win = '24h' | '7d' | '30d';

const SPORTS = process.env.NODE_ENV === 'production' ? 'https://sports.riocut.com' : 'http://localhost:5556';
const REASON: Record<string, string> = { 'auto-failed': 'Failed to load', 'user-report': 'Reported by viewers', stall: 'Stalled while playing' };
const href = (k: string) => `${SPORTS}/match/${k.replace(':', '/')}`;
const label = (k: string, t: string | null) => t ?? k.split(':').slice(1).join(':');

function Bars({ rows }: { rows: { key: string; label: React.ReactNode; count: number }[] }) {
    if (!rows.length) return <p className="py-6 text-center text-13 text-fg-4">No reports.</p>;
    const max = Math.max(...rows.map((r) => r.count), 1);
    return (
        <ul className="space-y-1">
            {rows.map((r) => (
                <li key={r.key} className="relative flex items-center justify-between gap-3 overflow-hidden rounded-md px-2 py-1.5 text-13">
                    <span className="absolute inset-y-0 left-0 rounded-md bg-white/[0.06]" style={{ width: `${(r.count / max) * 100}%` }} />
                    <span className="relative min-w-0 truncate text-fg-2">{r.label}</span>
                    <span className="relative tabular-nums text-fg">{r.count.toLocaleString()}</span>
                </li>
            ))}
        </ul>
    );
}

export default function SportsLive() {
    const [win, setWin] = useState<Win>('24h');
    const { data, isLoading } = useQuery({ queryKey: ['admin', 'sports', 'live', win], queryFn: () => api<Res>(`/api/admin/sports/live?window=${win}`), refetchInterval: 15_000 });

    return (
        <>
            <PageHeader title="Live now" description="Matches being watched right now (refreshes every 15 seconds), and streams viewers had trouble with."
                actions={<Link href="/admin/sports/providers" className="text-13 text-fg-3 hover:text-fg">Manage providers</Link>} />
            {isLoading || !data ? <Spinner /> : (
                <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <Stat label="Watching now" value={data.watching} />
                        <Stat label="Live matches" value={data.live.length} />
                        <Stat label={`Stream problems (${win})`} value={data.reports.total.toLocaleString()} />
                    </div>

                    {data.live.length ? (
                        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                            {data.live.map((m) => (
                                <li key={m.matchKey} className="flex items-center gap-3 bg-raised/40 px-4 py-2.5 text-13">
                                    <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-60" /><span className="relative h-2 w-2 rounded-full bg-red-400" /></span>
                                    <Link href={`/admin/matches/${encodeURIComponent(m.matchKey)}`} className="min-w-0 flex-1 truncate text-fg hover:underline">{label(m.matchKey, m.title)}</Link>
                                    <span className="text-xs capitalize text-fg-4">{m.matchKey.split(':')[0]}</span>
                                    <span className="w-24 text-right tabular-nums text-fg-2">{m.viewers} watching</span>
                                    <ActionMenu items={[
                                        { label: 'Details', icon: <Info />, href: `/admin/matches/${encodeURIComponent(m.matchKey)}` },
                                        { label: 'Open match', icon: <ExternalLink />, href: href(m.matchKey), external: true },
                                        { label: 'Match comments', icon: <MessageSquare />, href: `/admin/comments?search=${encodeURIComponent(m.matchKey)}` },
                                        { label: 'Copy link', icon: <Copy />, onClick: () => navigator.clipboard.writeText(href(m.matchKey)).then(() => toast.success('Link copied')) },
                                        'divider',
                                        { label: 'Sports providers', icon: <AlertTriangle />, href: '/admin/sports/providers' },
                                    ]} />
                                </li>
                            ))}
                        </ul>
                    ) : <EmptyState icon={<Radio />} title="Nobody is watching a match right now" />}

                    <div className="flex items-center justify-between">
                        <h2 className="text-13 font-medium text-fg">Stream problems</h2>
                        <Tabs<Win> tabs={[{ id: '24h', label: '24 hours' }, { id: '7d', label: '7 days' }, { id: '30d', label: '30 days' }]} value={win} onChange={setWin} />
                    </div>
                    <div className="grid gap-4 lg:grid-cols-2">
                        <Panel title="By provider"><Bars rows={data.reports.byProvider.map((r) => ({ key: r.name, label: r.name, count: r.count }))} /></Panel>
                        <Panel title="By problem"><Bars rows={data.reports.byReason.map((r) => ({ key: r.reason, label: REASON[r.reason] ?? r.reason, count: r.count }))} /></Panel>
                        <Panel title="Matches with the most problems">
                            <Bars rows={data.reports.byMatch.map((r) => ({ key: r.matchKey, label: <Link href={`/admin/matches/${encodeURIComponent(r.matchKey)}`} className="hover:underline">{label(r.matchKey, r.title)}</Link>, count: r.count }))} />
                        </Panel>
                        <Panel title="Where viewers were"><Bars rows={data.reports.byCountry.map((r) => ({ key: r.country, label: `${flag(r.country)} ${countryName(r.country)}`, count: r.count }))} /></Panel>
                    </div>
                </div>
            )}
        </>
    );
}
