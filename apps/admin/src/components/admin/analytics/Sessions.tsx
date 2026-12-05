'use client';

import { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight, Eye, MousePointerClick, Play } from 'lucide-react';
import { Drawer, Pagination, Select, Spinner, api, timeAgo } from '@/components/ui';
import { Tabs, countryName, flag, fmt, fmtDur } from './parts';
import { siteFor } from '@/lib/sites';

type Kind = 'all' | 'played' | 'bounced' | 'members';
type Row = {
    id: string; visitor: string; user: { id: string; name: string } | null; start: string; durationSec: number; pages: number; events: number; played: boolean;
    country: string | null; device: string | null; browser: string | null; referrer: string | null; apps: string[]; entry: string | null; exit: string | null;
};
type List = { total: number; page: number; pages: number; rows: Row[] };
type Journeys = { sessions: number; paths: { steps: string[]; more: boolean; sessions: number; played: number }[]; pages: { page: string; sessions: number }[]; next: { page: string; sessions: number }[] };
type Ev = { id: string; createdAt: string; app: string; type: string; name: string | null; path: string; title: string | null; duration: number | null; props: Record<string, unknown> | null; referrer: string | null; country: string | null; device: string | null; browser: string | null; os: string | null; screen: string | null; userId: string | null };

const LABEL: Record<string, string> = { '/': 'Home', '/search': 'Search', '/movies': 'Movies', '/tv': 'TV shows', '/movie/:id': 'Movie page', '/movie/:id/watch': 'Watching a movie', '/tv/:id': 'Show page', '/tv/:id/watch': 'Watching a show', '/match/:id': 'Match', '/login': 'Sign in', '/register': 'Sign up', '(left the site)': 'Left the site' };
const label = (p: string) => LABEL[p] ?? p;
const card = 'overflow-hidden rounded-xl border border-line bg-raised/50';
const head = 'flex items-center justify-between gap-3 border-b border-line px-4 py-2.5';

/** Analytics → Sessions and journeys. `params` is the page's range/app/filter query string. */
export default function Sessions({ params }: { params: string }) {
    const [from, setFrom] = useState('/movie/:id');
    const [kind, setKind] = useState<Kind>('all');
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState<Row | null>(null);
    const j = useQuery({ queryKey: ['admin', 'analytics', 'journeys', params, from], queryFn: () => api<Journeys>(`/api/admin/analytics/sessions?${params}&view=journeys&from=${encodeURIComponent(from)}`), placeholderData: keepPreviousData });
    const list = useQuery({ queryKey: ['admin', 'analytics', 'sessions', params, kind, page], queryFn: () => api<List>(`/api/admin/analytics/sessions?${params}&kind=${kind}&page=${page}`), placeholderData: keepPreviousData });
    const maxPath = Math.max(1, ...(j.data?.paths.map((p) => p.sessions) ?? [1]));
    const nextTotal = j.data?.next.reduce((a, x) => a + x.sessions, 0) ?? 0;

    return (
        <>
            <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
                <section className={card}>
                    <div className={head}><h3 className="text-13 font-medium text-fg">Common paths</h3><span className="text-xs text-fg-4">First 4 pages of each visit · {fmt(j.data?.sessions ?? 0)} visits</span></div>
                    {!j.data ? <div className="p-6"><Spinner /></div> : (
                        <ul className="divide-y divide-line">
                            {j.data.paths.map((p, i) => (
                                <li key={i} className="relative px-4 py-2.5">
                                    <span className="absolute inset-y-1 left-0 rounded-r bg-white/[0.035]" style={{ width: `${(p.sessions / maxPath) * 100}%` }} />
                                    <div className="relative flex items-center gap-3">
                                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-13">
                                            {p.steps.map((s, k) => (
                                                <span key={k} className="flex items-center gap-1">
                                                    {k > 0 && <ArrowRight className="h-3 w-3 text-fg-4" />}
                                                    <button onClick={() => setFrom(s)} className="rounded px-1 text-fg-2 hover:bg-raised-hover hover:text-fg" title={s}>{label(s)}</button>
                                                </span>
                                            ))}
                                            {p.more && <span className="text-fg-4">→ …</span>}
                                        </div>
                                        <span className="w-20 whitespace-nowrap text-right text-xs tabular-nums text-fg-3" title="Visits that started a video">{p.sessions ? Math.round((p.played / p.sessions) * 100) : 0}% play</span>
                                        <span className="w-12 text-right text-13 tabular-nums text-fg">{fmt(p.sessions)}</span>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <section className={card}>
                    <div className={head}>
                        <h3 className="text-13 font-medium text-fg">After this page</h3>
                        <Select value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto max-w-[200px]" aria-label="Page">
                            {[...new Set([from, ...(j.data?.pages.map((p) => p.page) ?? [])])].map((p) => <option key={p} value={p}>{label(p)}</option>)}
                        </Select>
                    </div>
                    {!j.data ? <div className="p-6"><Spinner /></div> : !j.data.next.length ? <p className="px-4 py-8 text-center text-13 text-fg-4">Nobody visited this page in the range.</p> : (
                        <ul className="space-y-0.5 p-3">
                            {j.data.next.map((x) => (
                                <li key={x.page} className="relative flex items-center gap-3 px-1 py-1.5 text-13">
                                    <span className="absolute inset-y-0.5 left-0 rounded bg-white/[0.045]" style={{ width: `${(x.sessions / nextTotal) * 100}%` }} />
                                    <span className={`relative min-w-0 flex-1 truncate pl-2 ${x.page === '(left the site)' ? 'text-fg-3' : 'text-fg-2'}`}>{label(x.page)}</span>
                                    <span className="relative w-12 text-right text-xs tabular-nums text-fg-3">{Math.round((x.sessions / nextTotal) * 100)}%</span>
                                    <span className="relative w-10 pr-2 text-right tabular-nums text-fg">{fmt(x.sessions)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            <section className={card}>
                <div className={head}>
                    <h3 className="text-13 font-medium text-fg">Recent visits</h3>
                    <Tabs<Kind> tabs={[{ id: 'all', label: 'All' }, { id: 'played', label: 'Watched something' }, { id: 'bounced', label: 'Left right away' }, { id: 'members', label: 'Members' }]} value={kind} onChange={(k) => { setKind(k); setPage(1); }} />
                </div>
                {!list.data ? <div className="p-6"><Spinner /></div> : !list.data.rows.length ? <p className="px-4 py-8 text-center text-13 text-fg-4">No visits match.</p> : (
                    <div className={`overflow-x-auto ${list.isFetching ? 'opacity-60' : ''}`}>
                        <table className="w-full">
                            <thead className="border-b border-line"><tr>{['When', 'Who', 'Path', 'Pages', 'Time', ''].map((h, i) => <th key={i} className={`px-4 py-2 text-2xs font-medium uppercase tracking-wide text-fg-4 ${i >= 3 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr></thead>
                            <tbody className="divide-y divide-line">
                                {list.data.rows.map((s) => (
                                    <tr key={s.id} onClick={() => setOpen(s)} className="cursor-pointer text-13 hover:bg-raised-hover">
                                        <td className="whitespace-nowrap px-4 py-2 text-fg-3">{timeAgo(s.start)}</td>
                                        <td className="whitespace-nowrap px-4 py-2 text-fg-2">
                                            {s.country && <span className="mr-1.5">{flag(s.country)}</span>}
                                            {s.user ? s.user.name : <span className="text-fg-3">{[s.device, s.browser].filter(Boolean).join(' · ') || 'Visitor'}</span>}
                                        </td>
                                        <td className="max-w-[360px] px-4 py-2"><span className="block truncate text-fg-3">{s.entry ?? '—'}{s.exit && s.exit !== s.entry ? <> <span className="text-fg-4">→</span> {s.exit}</> : null}</span></td>
                                        <td className="px-4 py-2 text-right tabular-nums text-fg-2">{s.pages}</td>
                                        <td className="px-4 py-2 text-right tabular-nums text-fg-3">{s.durationSec >= 1 ? fmtDur(s.durationSec) : '—'}</td>
                                        <td className="w-8 px-4 py-2 text-right">{s.played && <Play className="ml-auto h-3 w-3 fill-current text-accent" aria-label="Watched something" />}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {list.data && list.data.pages > 1 && <div className="border-t border-line px-4 py-2"><Pagination page={list.data.page} pages={list.data.pages} total={list.data.total} onPage={setPage} /></div>}
            </section>

            <Drawer open={!!open} onClose={() => setOpen(null)} title={open ? `Visit ${timeAgo(open.start)}` : ''}>{open && <Timeline s={open} />}</Drawer>
        </>
    );
}

function Timeline({ s }: { s: Row }) {
    const { data } = useQuery({ queryKey: ['admin', 'analytics', 'session', s.id], queryFn: () => api<{ events: Ev[]; visits: number }>(`/api/admin/analytics/sessions?id=${encodeURIComponent(s.id)}`) });
    if (!data) return <Spinner />;
    const first = data.events[0];
    const t0 = first ? new Date(first.createdAt).getTime() : 0;
    return (
        <div className="space-y-5">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-13">
                <Meta k="Who">{s.user ? <Link href={`/admin/users?u=${s.user.id}`} className="text-fg hover:underline">{s.user.name}</Link> : 'Anonymous visitor'}</Meta>
                <Meta k="Visits by them">{data.visits}</Meta>
                <Meta k="Where">{s.country ? `${flag(s.country)} ${countryName(s.country)}` : '—'}</Meta>
                <Meta k="Device">{[first?.device, first?.os, first?.browser].filter(Boolean).join(' · ') || '—'}</Meta>
                <Meta k="Came from">{s.referrer ?? 'Direct'}</Meta>
                <Meta k="Length">{s.durationSec >= 1 ? fmtDur(s.durationSec) : 'One page'}</Meta>
            </dl>
            <ol className="relative space-y-3 border-l border-line pl-4">
                {data.events.map((e) => {
                    const icon = e.type === 'pageview' ? <Eye className="h-3 w-3" /> : e.name === 'play' ? <Play className="h-3 w-3" /> : <MousePointerClick className="h-3 w-3" />;
                    const offset = Math.round((new Date(e.createdAt).getTime() - t0) / 1000);
                    return (
                        <li key={e.id} className="relative">
                            <span className={`absolute -left-[23px] top-0.5 grid h-3.5 w-3.5 place-items-center rounded-full border border-line bg-panel ${e.name === 'play' ? 'text-accent' : 'text-fg-4'}`}>{icon}</span>
                            <div className="flex items-baseline gap-2 text-13">
                                <span className="w-12 shrink-0 text-xs tabular-nums text-fg-4">+{fmtDur(offset) || '0s'}</span>
                                <div className="min-w-0 flex-1">
                                    {e.type === 'pageview' ? (
                                        <a href={siteFor(e.path, e.app)} target="_blank" rel="noopener noreferrer" className="block truncate text-fg-2 hover:underline" title={e.path}>{e.title?.replace(/\s*[|·–-]\s*Riocut.*$/i, '') || e.path}</a>
                                    ) : (
                                        <p className="text-fg-2">{eventText(e)}</p>
                                    )}
                                    <p className="truncate text-xs text-fg-4">{e.type === 'pageview' ? `${e.path}${e.duration ? ` · ${fmtDur(e.duration / 1000)} on page` : ''}` : e.path}</p>
                                </div>
                            </div>
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

function eventText(e: Ev) {
    const p = e.props ?? {};
    switch (e.name) {
        case 'play': return `Started playing ${p.title ?? ''}${p.server ? ` on ${p.server}` : ''}`;
        case 'search': return `Searched “${p.q ?? ''}”${p.results === 0 ? ' · no results' : ''}`;
        case 'server_switch': return `Switched server${p.from ? ` from ${p.from}` : ''}${p.to ? ` to ${p.to}` : ''}`;
        case 'web_vital': return `${p.metric ?? 'Speed'} ${p.value ?? ''}`;
        default: return e.name ?? 'Event';
    }
}

function Meta({ k, children }: { k: string; children: React.ReactNode }) {
    return <div><dt className="text-xs text-fg-4">{k}</dt><dd className="truncate text-fg-2">{children}</dd></div>;
}
