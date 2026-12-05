'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, CheckCircle2, ChevronRight } from 'lucide-react';
import { Button, PageHeader, api, timeAgo } from '@/components/ui';
import { Delta, Tabs, countryName, flag, fmt, fmtDur } from '@/components/admin/analytics/parts';
import type { InboxItem } from '@/lib/inbox';

type Point = { t: string; visitors: number; plays: number; signups: number; pageviews: number; sessions: number };
type K = { visitors: number; plays: number; watchHours: number; avgSessionSec: number; signedInUsers: number };
type Row = { name: string; visitors: number; views: number };
type Report = {
    kpis: { current: K; previous: K };
    timeseries: { unit: 'hour' | 'day' | 'week'; points: Point[]; previous: Point[] };
    breakdown: { countries: Row[] };
    content: { titles: { type: string; id: number; title: string; plays: number; viewers: number }[]; sports: Row[] };
};
type Server = { id: string; name: string; lastStatus: string | null; isDefault?: boolean };
type Home = {
    me: string; users: number; usersToday: number; usersWeek: number; rooms: number; takedowns: number;
    signups: { id: string; name: string; email: string; createdAt: string }[];
    comments: { pending: number; reported: number };
    servers: { video: Server[]; sports: Server[] };
    inbox: InboxItem[]; inboxTotal: number;
    audit: { id: string; summary: string; actorEmail: string; createdAt: string }[];
};
type Range = '24h' | '7d' | '30d';
type Metric = 'visitors' | 'plays' | 'signups';

const TZ = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC';
const RANGE_TEXT: Record<Range, string> = { '24h': 'the last 24 hours', '7d': 'the last 7 days', '30d': 'the last 30 days' };
const AXIS = { stroke: '#6b6b72', fontSize: 11, tickLine: false, axisLine: false } as const;
const DOT: Record<string, string> = { healthy: 'bg-emerald-400', degraded: 'bg-amber-400', offline: 'bg-red-400' };
const when = (t: string) => new Date(t + ':00');
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

function Card({ title, href, link, children, className = '' }: { title: string; href?: string; link?: string; children: ReactNode; className?: string }) {
    return (
        <section className={`flex flex-col rounded-xl border border-line bg-raised/50 ${className}`}>
            <header className="flex h-11 items-center justify-between border-b border-line px-4">
                <h2 className="text-13 font-medium text-fg">{title}</h2>
                {href && <Link href={href} className="flex items-center gap-0.5 text-xs text-fg-3 hover:text-fg">{link}<ChevronRight className="h-3 w-3" /></Link>}
            </header>
            <div className="flex-1 p-2">{children}</div>
        </section>
    );
}

/** Ranked rows with a faint bar behind each, sized against the top row. */
function Ranked({ rows, empty }: { rows: { key: string; label: ReactNode; value: number; sub?: string; href?: string }[]; empty: string }) {
    if (!rows.length) return <p className="px-2 py-6 text-center text-13 text-fg-4">{empty}</p>;
    const max = Math.max(...rows.map((r) => r.value), 1);
    return (
        <ol className="space-y-0.5">
            {rows.map((r) => {
                const inner = (
                    <>
                        <span className="absolute inset-y-0 left-0 rounded-md bg-raised-hover" style={{ width: `${(r.value / max) * 100}%` }} />
                        <span className="relative truncate text-fg-2">{r.label}</span>
                        <span className="relative ml-auto shrink-0 tabular-nums text-fg-3">{fmt(r.value)}{r.sub && <span className="text-fg-4"> {r.sub}</span>}</span>
                    </>
                );
                const cls = 'relative flex h-8 items-center gap-3 overflow-hidden rounded-md px-2.5 text-13';
                return <li key={r.key}>{r.href ? <Link href={r.href} className={`${cls} hover:text-fg [&:hover>span:nth-child(2)]:text-fg`}>{inner}</Link> : <div className={cls}>{inner}</div>}</li>;
            })}
        </ol>
    );
}

function ServerGroup({ title, href, list }: { title: string; href: string; list: Server[] }) {
    const down = list.filter((s) => s.lastStatus === 'offline').length;
    const slow = list.filter((s) => s.lastStatus === 'degraded').length;
    return (
        <div className="px-2 py-1.5">
            <Link href={href} className="mb-1.5 flex items-baseline justify-between text-xs hover:text-fg">
                <span className="text-fg-3">{title} <span className="text-fg-4">{list.length}</span></span>
                <span className={down ? 'text-red-400' : slow ? 'text-amber-400' : 'text-fg-4'}>
                    {!list.length ? 'None enabled' : down || slow ? [down && `${down} down`, slow && `${slow} slow`].filter(Boolean).join(' · ') : `All ${list.length} healthy`}
                </span>
            </Link>
            {/* only the ones worth a look, plus the default; the rest are summed up above */}
            <div className="flex flex-wrap gap-1">
                {list.filter((s) => s.isDefault || s.lastStatus !== 'healthy').map((s) => (
                    <span key={s.id} title={s.lastStatus ?? 'Not checked yet'} className="flex h-6 items-center gap-1.5 rounded border border-line px-1.5 text-xs text-fg-3">
                        <span className={`h-1.5 w-1.5 rounded-full ${DOT[s.lastStatus ?? ''] ?? 'bg-fg-4'}`} />{s.name}{s.isDefault && <span className="text-fg-4">· default</span>}
                    </span>
                ))}
            </div>
        </div>
    );
}

export default function Home() {
    const [range, setRange] = useState<Range>('7d');
    const [metric, setMetric] = useState<Metric>('visitors');
    const { data: r } = useQuery({ queryKey: ['admin', 'dashboard', range], queryFn: () => api<Report>(`/api/admin/analytics?range=${range}&tz=${encodeURIComponent(TZ)}`), refetchInterval: 5 * 60_000, placeholderData: keepPreviousData });
    const { data: h } = useQuery({ queryKey: ['admin', 'home'], queryFn: () => api<Home>('/api/admin/home'), refetchInterval: 60_000 });
    const { data: live } = useQuery({ queryKey: ['admin', 'analytics', 'live', ''], queryFn: () => api<{ visitors: number }>('/api/admin/analytics/realtime'), refetchInterval: 15_000 });

    const c = r?.kpis.current, p = r?.kpis.previous;
    const sum = (pts: Point[] | undefined, k: Metric) => (pts ?? []).reduce((a, x) => a + x[k], 0);
    const cells: { id: Metric | 'watch' | 'live'; label: ReactNode; value: string; cur?: number; prev?: number; hint?: string }[] = [
        { id: 'visitors', label: 'Visitors', value: c ? fmt(c.visitors) : '—', cur: c?.visitors, prev: p?.visitors },
        { id: 'plays', label: 'Video plays', value: c ? fmt(c.plays) : '—', cur: c?.plays, prev: p?.plays },
        { id: 'watch', label: 'Watch time', value: c ? `${fmt(c.watchHours)} h` : '—', cur: c?.watchHours, prev: p?.watchHours, hint: 'Visible time on player pages' },
        { id: 'signups', label: 'Sign-ups', value: r ? fmt(sum(r.timeseries.points, 'signups')) : '—', cur: sum(r?.timeseries.points, 'signups'), prev: sum(r?.timeseries.previous, 'signups') },
        { id: 'live', label: <span className="flex items-center gap-1.5"><span className="relative flex h-1.5 w-1.5"><span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/60" /><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /></span>Online now</span>, value: live ? fmt(live.visitors) : '—', hint: 'Active in the last 5 minutes' },
    ];
    const label = cells.find((x) => x.id === metric)?.label;
    const data = (r?.timeseries.points ?? []).map((pt, i) => ({ t: pt.t, cur: pt[metric], prev: r?.timeseries.previous?.[i]?.[metric] ?? null }));
    const unit = r?.timeseries.unit ?? 'day';
    const fmtT = (t: string, long = false) => unit === 'hour'
        ? when(t).toLocaleString([], long ? { weekday: 'short', hour: 'numeric', minute: '2-digit' } : { hour: 'numeric' })
        : when(t).toLocaleDateString([], long ? { weekday: 'short', month: 'short', day: 'numeric' } : range === '7d' ? { weekday: 'short' } : { month: 'short', day: 'numeric' });

    const attention = (h?.comments.pending ?? 0) + (h?.comments.reported ?? 0);

    return (
        <>
            <PageHeader
                title={h ? `${greeting()}, ${h.me.split(' ')[0]}` : 'Home'}
                description={`${new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })} · how ${RANGE_TEXT[range]} went, compared with the period before.`}
                actions={<>
                    <Tabs<Range> tabs={[{ id: '24h', label: '24h' }, { id: '7d', label: '7 days' }, { id: '30d', label: '30 days' }]} value={range} onChange={setRange} />
                    <Link href={`/admin/analytics?range=${range}`}><Button icon={<ArrowRight className="h-3.5 w-3.5" />}>Analytics</Button></Link>
                </>}
            />

            <div className="space-y-4">
                <section className="overflow-hidden rounded-xl border border-line bg-raised/50">
                    <div className="grid grid-cols-2 border-b border-line sm:grid-cols-5">
                        {cells.map((m) => {
                            const pick = m.id === 'visitors' || m.id === 'plays' || m.id === 'signups';
                            return (
                                <button key={m.id} disabled={!pick} onClick={() => pick && setMetric(m.id as Metric)} title={m.hint}
                                    className={`relative border-line px-4 py-3 text-left transition disabled:cursor-default sm:border-r sm:last:border-r-0 ${metric === m.id ? 'bg-raised-hover' : 'enabled:hover:bg-raised-hover/50'}`}>
                                    {metric === m.id && <span className="absolute inset-x-0 top-0 h-0.5 bg-accent" />}
                                    <p className="text-xs text-fg-3">{m.label}</p>
                                    <div className="mt-1 flex items-baseline gap-2">
                                        <span className="text-xl font-semibold tabular-nums text-fg">{m.value}</span>
                                        {m.cur != null && m.prev != null ? <Delta cur={m.cur} prev={m.prev} /> : m.id === 'live' && <span className="text-xs text-fg-4">last 5 min</span>}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    <div className="flex items-center gap-4 px-4 pt-3 text-xs text-fg-4">
                        <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded bg-accent" />This period</span>
                        <span className="flex items-center gap-1.5"><span className="w-3 border-t border-dashed border-fg-4" />Previous period</span>
                    </div>
                    <div className="h-60 px-2 pb-2 pt-2">
                        {r ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={data} margin={{ left: -8, right: 12, top: 10 }}>
                                    <defs>
                                        <linearGradient id="homeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2dd4bf" stopOpacity={0.12} /><stop offset="100%" stopColor="#2dd4bf" stopOpacity={0} /></linearGradient>
                                    </defs>
                                    <CartesianGrid stroke="#222225" vertical={false} />
                                    <XAxis dataKey="t" tickFormatter={(t) => fmtT(t)} {...AXIS} minTickGap={28} />
                                    <YAxis {...AXIS} allowDecimals={false} tickFormatter={fmt} width={44} />
                                    <Tooltip cursor={{ stroke: '#323237' }} content={({ active, payload, label: t }) => {
                                        if (!active || !payload?.length) return null;
                                        const row = payload[0].payload as (typeof data)[number];
                                        return (
                                            <div className="rounded-lg border border-[#323237] bg-[#1a1a1c] px-2.5 py-1.5 text-xs">
                                                <p className="mb-0.5 text-[#8b8b92]">{fmtT(String(t), true)}</p>
                                                <p className="text-fg">{label} <span className="tabular-nums">{row.cur.toLocaleString()}</span></p>
                                                {row.prev != null && <p className="text-fg-3">Previous <span className="tabular-nums">{row.prev.toLocaleString()}</span> <Delta cur={row.cur} prev={row.prev} /></p>}
                                            </div>
                                        );
                                    }} />
                                    <Area type="monotone" dataKey="prev" stroke="#5a5a62" strokeWidth={1} strokeDasharray="3 3" fill="transparent" dot={false} activeDot={false} isAnimationActive={false} />
                                    <Area type="monotone" dataKey="cur" stroke="#2dd4bf" strokeWidth={1.5} fill="url(#homeFill)" activeDot={{ r: 3, strokeWidth: 0, fill: '#2dd4bf' }} />
                                </AreaChart>
                            </ResponsiveContainer>
                        ) : <div className="h-full animate-pulse rounded-lg bg-raised/50" />}
                    </div>
                    {c && p && (
                        <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-4">
                            {([
                                ['Avg session', fmtDur(c.avgSessionSec), c.avgSessionSec, p.avgSessionSec],
                                ['Signed-in viewers', fmt(c.signedInUsers), c.signedInUsers, p.signedInUsers],
                                ['Accounts', h ? fmt(h.users) : '—', null, null, h ? `${h.usersToday} today` : ''],
                                ['Watch rooms open', h ? fmt(h.rooms) : '—', null, null],
                            ] as [string, string, number | null, number | null, string?][]).map(([k, v, cur, prev, sub]) => (
                                <div key={k} className="border-line px-4 py-2.5 sm:border-r sm:last:border-r-0">
                                    <dt className="text-xs text-fg-3">{k}</dt>
                                    <dd className="mt-0.5 flex items-baseline gap-1.5 text-13 tabular-nums text-fg">{v}{cur != null && prev != null && <Delta cur={cur} prev={prev} />}{sub && <span className="text-xs text-fg-4">{sub}</span>}</dd>
                                </div>
                            ))}
                        </dl>
                    )}
                </section>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card title={h?.inboxTotal ? `Needs attention · ${h.inboxTotal}` : 'Needs attention'} href="/admin/inbox" link="Inbox" className="lg:col-span-2">
                        {!h ? <div className="h-40 animate-pulse rounded-lg bg-raised/50" /> : h.inbox.length ? (
                            <ul className="space-y-0.5">
                                {h.inbox.map((i) => (
                                    <li key={i.key}>
                                        <Link href={i.link?.href ?? '/admin/inbox'} className="group flex items-start gap-2.5 rounded-md px-2.5 py-2 text-13 hover:bg-raised-hover">
                                            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${i.severity === 'high' ? 'bg-red-400' : 'bg-amber-400'}`} />
                                            <span className="min-w-0 flex-1"><span className="block truncate text-fg-2 group-hover:text-fg">{i.title}</span><span className="block truncate text-xs text-fg-4">{i.detail}</span></span>
                                            <span className="shrink-0 text-xs text-fg-4">{timeAgo(i.lastAt)}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="flex flex-col items-center gap-2 py-10 text-13 text-fg-4"><CheckCircle2 className="h-5 w-5" />Nothing needs attention.</p>}
                    </Card>

                    <Card title="Servers" href="/admin/settings/system" link="System status">
                        {h ? (
                            <div className="space-y-2">
                                <ServerGroup title="Movie servers" href="/admin/content" list={h.servers.video} />
                                <ServerGroup title="Sports providers" href="/admin/sports/providers" list={h.servers.sports} />
                            </div>
                        ) : <div className="h-40 animate-pulse rounded-lg bg-raised/50" />}
                    </Card>
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card title="Most played" href={`/admin/analytics?range=${range}&view=content`} link="All">
                        <Ranked empty="No plays yet." rows={(r?.content.titles ?? []).slice(0, 7).map((t) => ({ key: `${t.type}-${t.id}`, label: t.title, value: t.plays, href: `/admin/titles/${t.type}/${t.id}` }))} />
                    </Card>
                    <Card title="Top matches" href="/admin/sports/live" link="Live now">
                        <Ranked empty="No match views yet." rows={(r?.content.sports ?? []).slice(0, 7).map((m) => ({ key: m.name, label: m.name, value: m.visitors }))} />
                    </Card>
                    <Card title="Where viewers are" href={`/admin/analytics?range=${range}&view=audience`} link="Audience">
                        <Ranked empty="No country data yet." rows={(r?.breakdown.countries ?? []).slice(0, 7).map((x) => ({ key: x.name, label: <><span className="mr-1.5">{flag(x.name)}</span>{countryName(x.name)}</>, value: x.visitors }))} />
                    </Card>
                </div>

                <div className="grid gap-4 lg:grid-cols-3">
                    <Card title="Community" href="/admin/users?tab=new" link="Users">
                        {h && (
                            <>
                                <div className="mb-2 grid grid-cols-3 gap-1">
                                    {([
                                        ['New this week', h.usersWeek, '/admin/users?tab=new', false],
                                        ['To review', attention, '/admin/comments?status=pending', attention > 0],
                                        ['Takedowns', h.takedowns, '/admin/takedowns', false],
                                    ] as [string, number, string, boolean][]).map(([k, v, href, warn]) => (
                                        <Link key={k} href={href} className="rounded-md px-2.5 py-2 hover:bg-raised-hover">
                                            <p className={`text-lg font-semibold tabular-nums ${warn ? 'text-amber-400' : 'text-fg'}`}>{fmt(v)}</p>
                                            <p className="truncate text-xs text-fg-4">{k}</p>
                                        </Link>
                                    ))}
                                </div>
                                <p className="px-2.5 pb-1 text-xs text-fg-4">Latest sign-ups</p>
                                <ul>
                                    {h.signups.map((u) => (
                                        <li key={u.id}>
                                            <Link href={`/admin/users?u=${u.id}`} className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-13 hover:bg-raised-hover">
                                                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-raised-hover text-2xs font-semibold text-fg-2">{(u.name || u.email).charAt(0).toUpperCase()}</span>
                                                <span className="min-w-0 flex-1 truncate text-fg-2">{u.name || u.email}</span>
                                                <span className="shrink-0 text-xs text-fg-4">{timeAgo(u.createdAt)}</span>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </>
                        )}
                    </Card>

                    <Card title="Recent admin actions" href="/admin/settings/audit" link="Audit log" className="lg:col-span-2">
                        {h?.audit.length ? (
                            <ul>
                                {h.audit.map((a) => (
                                    <li key={a.id} className="flex items-center gap-3 rounded-md px-2.5 py-2 text-13">
                                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-2xs text-fg-3">{a.actorEmail.charAt(0).toUpperCase()}</span>
                                        <span className="min-w-0 flex-1 truncate text-fg-2">{a.summary}</span>
                                        <span className="shrink-0 text-xs text-fg-4">{a.actorEmail === 'system' ? 'Automatic' : a.actorEmail.split('@')[0]} · {timeAgo(a.createdAt)}</span>
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="py-10 text-center text-13 text-fg-4">No admin actions yet.</p>}
                    </Card>
                </div>
            </div>
        </>
    );
}
