'use client';

import { use } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Ban, BookOpen, ExternalLink, PenLine } from 'lucide-react';
import { ActionMenu, Badge, PageHeader, Panel, Spinner, Stat, api } from '@/components/ui';
import { countryName, flag, fmt, languageName } from '@/components/admin/analytics/parts';
import { DailyChart, Meter, Muted } from '@/components/DetailBits';
import { SITES } from '@/lib/sites';
import type { titleDetail } from '@/lib/detail';

type D = Awaited<ReturnType<typeof titleDetail>>;

export default function TitlePage({ params }: { params: Promise<{ type: string; id: string }> }) {
    const { type, id } = use(params);
    const { data: d, isLoading, error } = useQuery({ queryKey: ['admin', 'title', type, id], queryFn: () => api<D>(`/api/admin/titles/${type}/${id}`) });
    if (isLoading) return <Spinner />;
    if (error || !d) return <p className="text-13 text-fg-3">Couldn&apos;t load this title. {(error as Error)?.message}</p>;
    const site = `${SITES.movies}/${type}/${id}`;
    const maxServer = Math.max(1, ...d.servers.map((s) => s.ok + s.failed));
    const maxCountry = Math.max(1, ...d.countries.map((c) => c.count));

    return (
        <>
            <PageHeader
                title={d.title}
                description={<span className="flex flex-wrap items-center gap-2">{type === 'movie' ? 'Movie' : 'Show'}{d.year && ` · ${d.year}`} · TMDB {id}{d.takedown && <Badge tone="red" dot>Taken down</Badge>}</span>}
                actions={<>
                    <a href={site} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-raised px-3 text-13 text-fg-2 hover:bg-raised-hover">Open on Riocut <ExternalLink className="h-3.5 w-3.5" /></a>
                    <ActionMenu label="More" className="h-8 w-8 border border-line bg-raised" items={[
                        { label: 'Open on TMDB', icon: <ExternalLink />, href: `https://www.themoviedb.org/${type}/${id}`, external: true },
                        { label: 'Write a post about it', icon: <PenLine />, href: `/admin/blog/new?media=${type}:${id}&title=${encodeURIComponent(d.title)}` },
                        'divider',
                        d.takedown
                            ? { label: 'Manage takedown', icon: <Ban />, href: '/admin/takedowns' }
                            : { label: 'Take down…', icon: <Ban />, danger: true, href: `/admin/takedowns?kind=${type}&ref=${id}&title=${encodeURIComponent(d.title)}` },
                    ]} />
                </>}
            />

            <div className="grid gap-6 lg:grid-cols-[1fr_220px]">
                <div className="space-y-6">
                    <div className="grid grid-cols-3 gap-3">
                        <Stat label="Plays · 30 days" value={fmt(d.totals.plays)} />
                        <Stat label="Viewers" value={fmt(d.totals.viewers)} />
                        <Stat label="Watch time" value={`${d.totals.watchHours.toFixed(1)} h`} />
                    </div>
                    <Panel title="Plays per day">{d.totals.plays ? <DailyChart data={d.series} /> : <Muted>No plays in the last 30 days.</Muted>}</Panel>

                    <div className="grid gap-6 md:grid-cols-2">
                        <Panel title="Servers for this title" description="Player reports, last 30 days.">
                            {!d.servers.length ? <Muted>No player reports yet.</Muted> : (
                                <ul>{d.servers.map((s) => {
                                    const total = s.ok + s.failed, rate = Math.round((s.ok / total) * 100);
                                    return <Meter key={s.slug} label={s.name} value={total} max={maxServer} right={<><span className={rate < 60 ? 'text-red-400' : rate < 85 ? 'text-amber-400' : 'text-fg-2'}>{rate}%</span> <span className="text-fg-4">of {total}</span></>} />;
                                })}</ul>
                            )}
                        </Panel>
                        <Panel title="Where it's watched">
                            {!d.countries.length ? <Muted>No data yet.</Muted> : (
                                <ul>{d.countries.map((c) => <Meter key={c.country ?? 'x'} label={c.country ? `${flag(c.country)} ${countryName(c.country)}` : 'Unknown'} value={c.count} max={maxCountry} right={fmt(c.count)} />)}</ul>
                            )}
                        </Panel>
                    </div>

                    {d.languages.length > 0 && (
                        <Panel title="Language reports" description="What viewers said about the audio, per server." padded={false}>
                            <ul className="divide-y divide-line">
                                {d.languages.map((l, i) => (
                                    <li key={i} className="flex items-center gap-3 px-4 py-2.5 text-13">
                                        <span className={`h-1.5 w-1.5 rounded-full ${l.heard ? 'bg-emerald-400' : 'bg-red-400'}`} />
                                        <span className="flex-1 text-fg-2">{languageName(l.lang)} {l.heard ? 'heard' : 'missing'} on {l.server}</span>
                                        <span className="tabular-nums text-fg-3">{l.count}</span>
                                    </li>
                                ))}
                            </ul>
                        </Panel>
                    )}
                </div>

                <aside className="space-y-4">
                    {d.poster && <img src={`https://image.tmdb.org/t/p/w342${d.poster}`} alt="" className="w-full rounded-lg border border-line" />}
                    {d.overview && <p className="text-13 leading-relaxed text-fg-3">{d.overview}</p>}
                    {d.takedown && (
                        <div className="rounded-lg border border-line bg-raised p-3 text-13">
                            <p className="flex items-center gap-2 text-fg"><span className="h-1.5 w-1.5 rounded-full bg-red-400" />Hidden from the sites</p>
                            <p className="mt-1 text-xs text-fg-4">{d.takedown.reason} · {new Date(d.takedown.createdAt).toLocaleDateString()}</p>
                        </div>
                    )}
                    <div>
                        <p className="mb-1.5 text-xs font-medium text-fg-3">Blog posts</p>
                        {d.posts.length ? d.posts.map((p) => (
                            <Link key={p.id} href={`/admin/blog/${p.id}`} className="flex items-center gap-2 rounded-md px-1 py-1 text-13 text-fg-2 hover:bg-raised-hover"><BookOpen className="h-3.5 w-3.5 text-fg-4" /><span className="truncate">{p.title}</span></Link>
                        )) : <Link href={`/admin/blog/new?media=${type}:${id}&title=${encodeURIComponent(d.title)}`} className="text-13 text-fg-3 hover:text-fg">Write the first one →</Link>}
                    </div>
                </aside>
            </div>
        </>
    );
}
