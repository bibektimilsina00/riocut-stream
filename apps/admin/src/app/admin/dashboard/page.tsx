'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { ArrowRight } from 'lucide-react';
import { RecentActivity } from '@/components/admin/RecentActivity';
import { Card, Kpi, countryName, flag, fmt, fmtDur, type BarRow } from '@/components/admin/analytics/parts';
import { useStatsOverview } from '@/lib/hooks/useAdmin';

type K = { visitors: number; pageviews: number; plays: number; watchHours: number; avgSessionSec: number; bounceRate: number };
type Report = {
    kpis: { current: K; previous: K };
    timeseries: { points: { t: string; visitors: number; signups: number }[] };
    breakdown: { pages: BarRow[]; countries: BarRow[] };
    content: { titles: { type: string; id: number; title: string; plays: number }[] };
    product: { newUsers: number; totalUsers: number };
};

const TZ = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC';

/** Overview: the last 7 days at a glance. Everything here is live data; details live under Site Analytics. */
export default function AdminDashboard() {
    const { data: stats } = useStatsOverview();
    const { data: r } = useQuery({
        queryKey: ['admin', 'dashboard', '7d'],
        queryFn: async () => (await axios.get<Report>(`/api/admin/analytics?range=7d&tz=${encodeURIComponent(TZ)}`)).data,
        refetchInterval: 5 * 60_000,
    });
    const { data: live } = useQuery({
        queryKey: ['admin', 'analytics', 'live', ''],
        queryFn: async () => (await axios.get<{ visitors: number }>('/api/admin/analytics/realtime')).data,
        refetchInterval: 15_000,
    });
    const c = r?.kpis.current, p = r?.kpis.previous;

    return (
        <div className="space-y-6 pb-16">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-3xl font-bold text-white">Dashboard</h1>
                    <p className="mt-1 text-sm text-gray-400">The last 7 days, compared with the 7 before.</p>
                </div>
                <Link href="/admin/analytics" className="flex items-center gap-1.5 rounded-lg bg-teal-500/15 px-3 py-2 text-sm font-medium text-teal-300 hover:bg-teal-500/25">
                    Full analytics <ArrowRight className="h-4 w-4" />
                </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                    <p className="flex items-center gap-2 text-xs font-medium text-emerald-300">
                        <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
                        Online now
                    </p>
                    <p className="mt-2 text-2xl font-bold tabular-nums text-white">{live?.visitors ?? '—'}</p>
                    <p className="mt-1 text-xs text-gray-500">active in the last 5 min</p>
                </div>
                {c && p ? (
                    <>
                        <Kpi label="Visitors" value={fmt(c.visitors)} cur={c.visitors} prev={p.visitors} />
                        <Kpi label="Video plays" value={fmt(c.plays)} cur={c.plays} prev={p.plays} />
                        <Kpi label="Watch time" value={`${fmt(c.watchHours)} h`} cur={c.watchHours} prev={p.watchHours} />
                        <Kpi label="Pageviews" value={fmt(c.pageviews)} cur={c.pageviews} prev={p.pageviews} />
                        <Kpi label="Avg session" value={fmtDur(c.avgSessionSec)} cur={c.avgSessionSec} prev={p.avgSessionSec} />
                        <Kpi label="Bounce rate" value={`${c.bounceRate.toFixed(1)}%`} cur={c.bounceRate} prev={p.bounceRate} invert />
                    </>
                ) : Array.from({ length: 6 }, (_, i) => <div key={i} className="h-[106px] animate-pulse rounded-2xl bg-gray-900/70" />)}
                <div className="rounded-2xl border border-gray-800 bg-gray-900/70 p-4">
                    <p className="text-xs font-medium text-gray-400">Accounts</p>
                    <p className="mt-2 text-2xl font-bold tabular-nums text-white">{fmt(stats?.totalUsers ?? r?.product.totalUsers ?? 0)}</p>
                    <p className="mt-1 text-xs text-gray-500">+{fmt(r?.product.newUsers ?? 0)} this week · {stats?.usersToday ?? 0} today</p>
                </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                <Card title="Visitors, last 7 days" className="lg:col-span-2">
                    <div className="h-56">
                        {r && (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={r.timeseries.points} margin={{ left: 0, right: 0, top: 8 }}>
                                    <defs>
                                        <linearGradient id="dfill" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#2dd4bf" stopOpacity={0.35} />
                                            <stop offset="100%" stopColor="#2dd4bf" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <XAxis dataKey="t" tickFormatter={(t) => new Date(t + ':00').toLocaleDateString([], { weekday: 'short' })} stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} />
                                    <Tooltip contentStyle={{ background: '#111827', border: '1px solid #374151', borderRadius: 12, fontSize: 12 }} labelFormatter={(t) => new Date(t + ':00').toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })} />
                                    <Area type="monotone" dataKey="visitors" name="Visitors" stroke="#2dd4bf" strokeWidth={2} fill="url(#dfill)" />
                                    <Area type="monotone" dataKey="signups" name="Sign-ups" stroke="#a78bfa" strokeWidth={2} fill="transparent" />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </Card>
                <Card title="Watch rooms">
                    <p className="text-4xl font-bold tabular-nums text-white">{stats?.activeRooms ?? 0}</p>
                    <p className="text-sm text-gray-400">active right now</p>
                    <p className="mt-4 text-2xl font-semibold tabular-nums text-white">{stats?.sessionsToday ?? 0}</p>
                    <p className="text-sm text-gray-400">created today</p>
                </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
                <Card title="Top titles this week">
                    <ol className="space-y-2 text-sm">
                        {(r?.content.titles ?? []).slice(0, 6).map((t, i) => (
                            <li key={`${t.type}-${t.id}`} className="flex justify-between gap-3">
                                <span className="truncate text-gray-200"><span className="mr-2 text-xs text-gray-500">{i + 1}</span>{t.title}</span>
                                <span className="tabular-nums text-white">{fmt(t.plays)}</span>
                            </li>
                        ))}
                        {r && !r.content.titles.length && <li className="text-gray-500">No plays yet.</li>}
                    </ol>
                </Card>
                <Card title="Top pages">
                    <ol className="space-y-2 text-sm">
                        {(r?.breakdown.pages ?? []).slice(0, 6).map((x) => (
                            <li key={x.name} className="flex justify-between gap-3"><span className="truncate text-gray-200">{x.name}</span><span className="tabular-nums text-white">{fmt(x.views)}</span></li>
                        ))}
                        {r && !r.breakdown.pages.length && <li className="text-gray-500">No pageviews yet.</li>}
                    </ol>
                </Card>
                <Card title="Top countries">
                    <ol className="space-y-2 text-sm">
                        {(r?.breakdown.countries ?? []).slice(0, 6).map((x) => (
                            <li key={x.name} className="flex justify-between gap-3"><span className="truncate text-gray-200">{flag(x.name)} {countryName(x.name)}</span><span className="tabular-nums text-white">{fmt(x.visitors)}</span></li>
                        ))}
                        {r && !r.breakdown.countries.length && <li className="text-gray-500">No country data yet.</li>}
                    </ol>
                </Card>
            </div>

            <RecentActivity />
        </div>
    );
}
