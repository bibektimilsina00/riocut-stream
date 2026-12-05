'use client';

import { use } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Ban, Copy, ExternalLink, MessageSquare } from 'lucide-react';
import { toast } from 'react-toastify';
import { ActionMenu, Badge, PageHeader, Panel, Spinner, Stat, api, timeAgo } from '@/components/ui';
import { fmt } from '@/components/admin/analytics/parts';
import { DailyChart, Meter, Muted } from '@/components/DetailBits';
import { SITES } from '@/lib/sites';
import type { matchDetail } from '@/lib/detail';

type D = Awaited<ReturnType<typeof matchDetail>>;
const REASON: Record<string, string> = { 'auto-failed': 'Failed to load', 'user-report': 'Reported by viewers', stall: 'Stalled' };

export default function MatchPage({ params }: { params: Promise<{ key: string }> }) {
    const key = decodeURIComponent(use(params).key);
    const { data: d, isLoading, error } = useQuery({ queryKey: ['admin', 'match', key], queryFn: () => api<D>(`/api/admin/matches/${encodeURIComponent(key)}`), refetchInterval: 15_000 });
    if (isLoading) return <Spinner />;
    if (error || !d) return <p className="text-13 text-fg-3">Couldn&apos;t load this match. {(error as Error)?.message}</p>;
    const site = `${SITES.sports}${d.path}`;
    const maxRep = Math.max(1, ...d.reports.map((r) => r.count));

    return (
        <>
            <PageHeader
                title={d.title}
                description={<span className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs">{key}</span>{d.watching > 0 && <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />{d.watching} watching now</span>}{d.takedown && <Badge tone="red" dot>Taken down</Badge>}</span>}
                actions={<>
                    <a href={site} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-raised px-3 text-13 text-fg-2 hover:bg-raised-hover">Open match <ExternalLink className="h-3.5 w-3.5" /></a>
                    <ActionMenu label="More" className="h-8 w-8 border border-line bg-raised" items={[
                        { label: 'All comments', icon: <MessageSquare />, href: `/admin/comments?search=${encodeURIComponent(key)}` },
                        { label: 'Copy link', icon: <Copy />, onClick: () => navigator.clipboard.writeText(site).then(() => toast.success('Link copied')) },
                        'divider',
                        d.takedown
                            ? { label: 'Manage takedown', icon: <Ban />, href: '/admin/takedowns' }
                            : { label: 'Take down…', icon: <Ban />, danger: true, href: `/admin/takedowns?kind=match&ref=${encodeURIComponent(key)}&title=${encodeURIComponent(d.title)}` },
                    ]} />
                </>}
            />
            <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Page views · 30 days" value={fmt(d.totals.views)} />
                <Stat label="Visitors" value={fmt(d.totals.visitors)} />
                <Stat label="Plays" value={fmt(d.totals.plays)} />
                <Stat label="Comments" value={fmt(d.totals.comments)} />
            </div>
            <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
                <div className="space-y-6">
                    <Panel title="Plays per day">{d.totals.plays ? <DailyChart data={d.series} /> : <Muted>No plays in the last 14 days.</Muted>}</Panel>
                    <Panel title="Stream problems" description="Last 30 days.">
                        {!d.reports.length ? <Muted>No problems reported.</Muted> : (
                            <>
                                <ul>{d.reports.map((r) => <Meter key={r.provider} label={r.provider} value={r.count} max={maxRep} right={fmt(r.count)} />)}</ul>
                                <p className="mt-3 text-xs text-fg-4">{d.reasons.map((r) => `${r.count} ${REASON[r.reason] ?? r.reason}`).join(' · ')}</p>
                            </>
                        )}
                    </Panel>
                </div>
                <Panel title="Latest comments" padded={false} actions={<Link href={`/admin/comments?search=${encodeURIComponent(key)}`} className="text-xs text-fg-3 hover:text-fg">See all</Link>}>
                    {!d.comments.length ? <Muted>No comments.</Muted> : (
                        <ul className="divide-y divide-line">
                            {d.comments.map((c) => (
                                <li key={c.id} className="px-4 py-2.5 text-13">
                                    <p className="flex items-center gap-2 text-xs text-fg-4"><span className="text-fg-3">{c.authorName}</span>{timeAgo(c.createdAt)}{c.status === 'pending' && <span className="text-amber-400">held</span>}</p>
                                    <p className="mt-0.5 line-clamp-3 text-fg-2">{c.content}</p>
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>
            </div>
        </>
    );
}
