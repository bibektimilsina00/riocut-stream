'use client';

import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import axios from 'axios';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, Download, RefreshCw, X } from 'lucide-react';
import {
    BarList, Card, Empty, Kpi, Tabs, countryName, downloadCsv, flag, fmt, fmtDur, languageName, type BarRow,
} from '@/components/admin/analytics/parts';

// ---------------------------------------------------------------- types (mirror lib/analytics.ts)

type Kpis = {
    visitors: number; newVisitors: number; pageviews: number; sessions: number; bounceRate: number; avgSessionSec: number;
    avgPageSec: number; viewsPerSession: number; plays: number; playRate: number; watchHours: number; searches: number; signedInUsers: number;
};
type Report = {
    range: { from: string; to: string; tz: string };
    kpis: { current: Kpis; previous: Kpis };
    timeseries: { unit: 'hour' | 'day' | 'week'; points: { t: string; pageviews: number; visitors: number; sessions: number; plays: number; signups: number }[] };
    breakdown: Record<'pages' | 'titles' | 'entry' | 'exit' | 'referrers' | 'utmSource' | 'utmMedium' | 'utmCampaign' | 'countries' | 'devices' | 'browsers' | 'os' | 'languages' | 'screens' | 'apps', BarRow[]>;
    events: BarRow[];
    content: {
        titles: { type: string; id: number; title: string; plays: number; viewers: number }[];
        sports: BarRow[]; split: BarRow[]; searches: BarRow[]; zeroSearches: BarRow[];
        watched: { path: string; title: string; visitors: number; hours: number }[];
        servers: { slug: string; name: string; loads: number; titles: number; away: number; viaNext: number; ok: number; bailed: number; timeout: number }[];
    };
    funnel: { step: string; count: number }[];
    retention: { cohort: string; size: number; weeks: number[] }[];
    heatmap: { d: number; h: number; c: number }[];
    people: { signedInSessionShare: number; topUsers: { id: string; name: string | null; email: string | null; views: number; plays: number; watchHours: number; lastSeen: string }[] };
    product: Record<string, number>;
};
type Live = {
    visitors: number; views: number;
    pages: { name: string; title: string | null; visitors: number }[];
    countries: BarRow[]; devices: BarRow[]; apps: BarRow[];
    perMinute: { t: string; views: number }[];
    recent: { id: string; createdAt: string; app: string; type: string; name: string | null; path: string; title: string | null; country: string | null; device: string | null; browser: string | null; props: Record<string, unknown> | null }[];
};

const RANGES = [
    { id: '24h', label: '24 hours' }, { id: '7d', label: '7 days' }, { id: '30d', label: '30 days' },
    { id: '90d', label: '90 days' }, { id: '12m', label: '12 months' }, { id: 'custom', label: 'Custom' },
] as const;
const APPS = [{ id: '', label: 'All sites' }, { id: 'movies', label: 'Movies' }, { id: 'sports', label: 'Sports' }, { id: 'tv', label: 'TV' }, { id: 'blog', label: 'Blog' }] as const;
const METRICS = [
    { id: 'visitors', label: 'Visitors' }, { id: 'pageviews', label: 'Pageviews' }, { id: 'sessions', label: 'Sessions' },
    { id: 'plays', label: 'Plays' }, { id: 'signups', label: 'Sign-ups' },
] as const;
const FILTER_LABEL: Record<string, string> = {
    path: 'Page', referrer: 'Referrer', country: 'Country', device: 'Device', browser: 'Browser', os: 'OS',
    language: 'Language', utmSource: 'UTM source', utmMedium: 'UTM medium', utmCampaign: 'UTM campaign', screen: 'Screen',
};
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SITE = process.env.NEXT_PUBLIC_RIOCUT_URL || 'https://riocut.com';
const TZ = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC';

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');

function tick(t: string, unit: 'hour' | 'day' | 'week') {
    const d = new Date(t + ':00');
    return unit === 'hour' ? d.toLocaleTimeString([], { hour: 'numeric' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function AnalyticsPage() {
    const [range, setRange] = useState<(typeof RANGES)[number]['id']>('7d');
    const [custom, setCustom] = useState({ from: '', to: '' });
    const [app, setApp] = useState('');
    const [filters, setFilters] = useState<Record<string, string>>({});
    const [metric, setMetric] = useState<(typeof METRICS)[number]['id']>('visitors');
    const [pagesTab, setPagesTab] = useState<'pages' | 'titles' | 'entry' | 'exit'>('pages');
    const [srcTab, setSrcTab] = useState<'referrers' | 'utmSource' | 'utmMedium' | 'utmCampaign'>('referrers');
    const [geoTab, setGeoTab] = useState<'countries' | 'languages'>('countries');
    const [techTab, setTechTab] = useState<'devices' | 'browsers' | 'os' | 'screens'>('devices');
    const [searchTab, setSearchTab] = useState<'top' | 'zero'>('top');

    const params = useMemo(() => {
        const p = new URLSearchParams({ range, tz: TZ });
        if (range === 'custom' && custom.from && custom.to) {
            p.set('from', new Date(custom.from + 'T00:00').toISOString());
            p.set('to', new Date(custom.to + 'T23:59:59').toISOString());
        } else if (range === 'custom') p.set('range', '30d');
        if (app) p.set('app', app);
        for (const [k, v] of Object.entries(filters)) p.set(`f.${k}`, v);
        return p.toString();
    }, [range, custom, app, filters]);

    const report = useQuery({
        queryKey: ['admin', 'analytics', params],
        queryFn: async () => (await axios.get<Report>(`/api/admin/analytics?${params}`)).data,
        placeholderData: keepPreviousData,
        refetchInterval: 5 * 60_000,
    });
    const live = useQuery({
        queryKey: ['admin', 'analytics', 'live', app],
        queryFn: async () => (await axios.get<Live>(`/api/admin/analytics/realtime${app ? `?app=${app}` : ''}`)).data,
        refetchInterval: 15_000,
    });

    const r = report.data;
    const pick = (key: string) => (name: string) => setFilters((f) => ({ ...f, [key]: name === 'Direct / none' ? '(none)' : name }));
    const cur = r?.kpis.current, prev = r?.kpis.previous;

    return (
        <div className="space-y-6 pb-16">
            {/* Header + controls */}
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-white">Site Analytics</h1>
                    <p className="mt-1 text-sm text-gray-400">
                        First-party, cookie-free tracking across every Riocut site. Times shown in {TZ}.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Tabs tabs={APPS.map((a) => ({ id: a.id, label: a.label }))} value={app} onChange={setApp} />
                    <Tabs tabs={RANGES.map((x) => ({ id: x.id, label: x.label }))} value={range} onChange={setRange} />
                    {range === 'custom' && (
                        <div className="flex items-center gap-1 text-xs text-gray-400">
                            <input type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} className="rounded-md border border-gray-700 bg-gray-800 px-2 py-1 text-white [color-scheme:dark]" />
                            to
                            <input type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} className="rounded-md border border-gray-700 bg-gray-800 px-2 py-1 text-white [color-scheme:dark]" />
                        </div>
                    )}
                    <button onClick={() => { report.refetch(); live.refetch(); }} title="Refresh" className="grid h-8 w-8 place-items-center rounded-lg bg-gray-800 text-gray-300 hover:text-white">
                        <RefreshCw className={`h-4 w-4 ${report.isFetching ? 'animate-spin' : ''}`} />
                    </button>
                </div>
            </div>

            {/* Active filters */}
            {Object.keys(filters).length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-gray-500">Filtered by</span>
                    {Object.entries(filters).map(([k, v]) => (
                        <button key={k} onClick={() => setFilters(({ [k]: _, ...rest }) => rest)} className="flex items-center gap-1.5 rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-xs text-teal-200 hover:bg-teal-500/20">
                            <span className="text-teal-400/70">{FILTER_LABEL[k] ?? k}:</span>
                            {k === 'country' && v !== '(none)' ? `${flag(v)} ${countryName(v)}` : v}
                            <X className="h-3 w-3" />
                        </button>
                    ))}
                    <button onClick={() => setFilters({})} className="text-xs text-gray-400 underline-offset-2 hover:text-white hover:underline">Clear all</button>
                </div>
            )}

            {report.isError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
                    Couldn&apos;t load analytics. {(report.error as Error)?.message}
                </div>
            )}

            {/* Realtime */}
            <LiveCard live={live.data} />

            {!r || !cur || !prev ? (
                <div className="grid h-64 place-items-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-gray-700 border-t-teal-400" /></div>
            ) : (
                <div className={`space-y-6 transition-opacity ${report.isFetching ? 'opacity-70' : ''}`}>
                    {/* KPIs */}
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
                        <Kpi label="Visitors" value={fmt(cur.visitors)} cur={cur.visitors} prev={prev.visitors} hint="Unique browsers" />
                        <Kpi label="New visitors" value={fmt(cur.newVisitors)} cur={cur.newVisitors} prev={prev.newVisitors} hint="First ever visit falls in this range" />
                        <Kpi label="Pageviews" value={fmt(cur.pageviews)} cur={cur.pageviews} prev={prev.pageviews} />
                        <Kpi label="Sessions" value={fmt(cur.sessions)} cur={cur.sessions} prev={prev.sessions} hint="A session ends after 30 min of inactivity" />
                        <Kpi label="Views / session" value={cur.viewsPerSession.toFixed(1)} cur={cur.viewsPerSession} prev={prev.viewsPerSession} />
                        <Kpi label="Bounce rate" value={`${cur.bounceRate.toFixed(1)}%`} cur={cur.bounceRate} prev={prev.bounceRate} invert hint="Sessions with a single pageview" />
                        <Kpi label="Avg session" value={fmtDur(cur.avgSessionSec)} cur={cur.avgSessionSec} prev={prev.avgSessionSec} />
                        <Kpi label="Avg time on page" value={fmtDur(cur.avgPageSec)} cur={cur.avgPageSec} prev={prev.avgPageSec} hint="Visible-tab time only" />
                        <Kpi label="Video plays" value={fmt(cur.plays)} cur={cur.plays} prev={prev.plays} hint="A server finished loading a title" />
                        <Kpi label="Play rate" value={`${cur.playRate.toFixed(1)}%`} cur={cur.playRate} prev={prev.playRate} hint="Sessions that started at least one video" />
                        <Kpi label="Watch time" value={`${fmt(cur.watchHours)} h`} cur={cur.watchHours} prev={prev.watchHours} hint="Visible time spent on player pages" />
                        <Kpi label="Signed-in users" value={fmt(cur.signedInUsers)} cur={cur.signedInUsers} prev={prev.signedInUsers} />
                    </div>

                    {/* Trend chart */}
                    <Card
                        title="Traffic over time"
                        action={
                            <div className="flex items-center gap-2">
                                <Tabs tabs={METRICS.map((m) => ({ id: m.id, label: m.label }))} value={metric} onChange={setMetric} />
                                <button
                                    onClick={() => downloadCsv('traffic', ['time', 'visitors', 'pageviews', 'sessions', 'plays', 'signups'], r.timeseries.points.map((p) => [p.t, p.visitors, p.pageviews, p.sessions, p.plays, p.signups]))}
                                    title="Download CSV" className="text-gray-500 hover:text-gray-300"
                                ><Download className="h-4 w-4" /></button>
                            </div>
                        }
                    >
                        <div className="h-72">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={r.timeseries.points} margin={{ left: -10, right: 8, top: 8 }}>
                                    <defs>
                                        <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor="#2dd4bf" stopOpacity={0.35} />
                                            <stop offset="100%" stopColor="#2dd4bf" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid stroke="#1f2937" vertical={false} />
                                    <XAxis dataKey="t" tickFormatter={(t) => tick(t, r.timeseries.unit)} stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} minTickGap={24} />
                                    <YAxis stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={fmt} />
                                    <Tooltip
                                        contentStyle={{ background: '#111827', border: '1px solid #374151', borderRadius: 12, fontSize: 12 }}
                                        labelFormatter={(t) => new Date(t + ':00').toLocaleString([], r.timeseries.unit === 'hour' ? { weekday: 'short', hour: 'numeric', minute: '2-digit' } : { weekday: 'short', month: 'short', day: 'numeric' })}
                                        formatter={(v: number) => [v.toLocaleString(), METRICS.find((m) => m.id === metric)?.label]}
                                    />
                                    <Area type="monotone" dataKey={metric} stroke="#2dd4bf" strokeWidth={2} fill="url(#fill)" />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </Card>

                    {/* Breakdowns */}
                    <div className="grid gap-6 lg:grid-cols-2">
                        <Card title="Pages" action={<Tabs tabs={[{ id: 'pages', label: 'Top pages' }, { id: 'titles', label: 'By title' }, { id: 'entry', label: 'Entry' }, { id: 'exit', label: 'Exit' }]} value={pagesTab} onChange={setPagesTab} />}>
                            <BarList
                                rows={r.breakdown[pagesTab]}
                                onPick={pagesTab === 'titles' ? undefined : pick('path')}
                                extraLabel={pagesTab === 'pages' ? 'Avg time' : undefined}
                                extraFmt={fmtDur}
                                csv={`pages-${pagesTab}`}
                            />
                        </Card>
                        <Card title="Sources" hint="Where visitors came from. Links between Riocut sites are not counted as referrals." action={<Tabs tabs={[{ id: 'referrers', label: 'Referrers' }, { id: 'utmSource', label: 'UTM source' }, { id: 'utmMedium', label: 'Medium' }, { id: 'utmCampaign', label: 'Campaign' }]} value={srcTab} onChange={setSrcTab} />}>
                            <BarList
                                rows={r.breakdown[srcTab]}
                                metric="visitors"
                                onPick={pick(srcTab === 'referrers' ? 'referrer' : srcTab)}
                                label={(x) => srcTab === 'referrers' && x.name !== 'Direct / none' ? (
                                    <span className="flex items-center gap-2">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={`https://icons.duckduckgo.com/ip3/${x.name}.ico`} alt="" className="h-4 w-4 rounded-sm" loading="lazy" />
                                        {x.name}
                                    </span>
                                ) : x.name}
                                empty={srcTab === 'referrers' ? 'No visits yet.' : 'No tagged links yet. Add ?utm_source=… to links you share.'}
                                csv={`sources-${srcTab}`}
                            />
                        </Card>
                        <Card title="Locations" action={<Tabs tabs={[{ id: 'countries', label: 'Countries' }, { id: 'languages', label: 'Languages' }]} value={geoTab} onChange={setGeoTab} />}>
                            <BarList
                                rows={r.breakdown[geoTab]}
                                metric="visitors"
                                onPick={pick(geoTab === 'countries' ? 'country' : 'language')}
                                label={(x) => geoTab === 'countries' ? <span>{flag(x.name)} {countryName(x.name)}</span> : `${languageName(x.name)} (${x.name})`}
                                empty={geoTab === 'countries' ? 'No country data yet (it comes from Cloudflare).' : undefined}
                                csv={geoTab}
                            />
                        </Card>
                        <Card title="Technology" action={<Tabs tabs={[{ id: 'devices', label: 'Devices' }, { id: 'browsers', label: 'Browsers' }, { id: 'os', label: 'OS' }, { id: 'screens', label: 'Screens' }]} value={techTab} onChange={setTechTab} />}>
                            <BarList
                                rows={r.breakdown[techTab]}
                                metric="visitors"
                                onPick={pick(techTab === 'devices' ? 'device' : techTab === 'browsers' ? 'browser' : techTab === 'os' ? 'os' : 'screen')}
                                label={(x) => <span className="capitalize">{x.name}</span>}
                                csv={techTab}
                            />
                        </Card>
                    </div>

                    {!app && r.breakdown.apps.length > 1 && (
                        <Card title="Sites">
                            <BarList rows={r.breakdown.apps} metric="visitors" label={(x) => <span className="capitalize">{x.name}</span>} />
                        </Card>
                    )}

                    {/* Content */}
                    <h2 className="pt-4 text-lg font-semibold text-white">Content</h2>
                    <div className="grid gap-6 lg:grid-cols-2">
                        <Card title="Most played titles" hint="Distinct sessions where a server loaded the title">
                            {r.content.titles.length ? (
                                <table className="w-full text-sm">
                                    <thead className="text-left text-[11px] uppercase tracking-wider text-gray-500">
                                        <tr><th className="pb-2 font-medium">Title</th><th className="pb-2 text-right font-medium">Plays</th><th className="pb-2 text-right font-medium">Viewers</th></tr>
                                    </thead>
                                    <tbody>
                                        {r.content.titles.map((t, i) => (
                                            <tr key={`${t.type}-${t.id}`} className="border-t border-gray-800/70">
                                                <td className="py-2">
                                                    <a href={`${SITE}/${t.type}/${t.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-gray-200 hover:text-teal-300">
                                                        <span className="w-5 text-xs tabular-nums text-gray-500">{i + 1}</span>
                                                        <span className="truncate">{t.title}</span>
                                                        <span className="rounded bg-gray-800 px-1.5 py-0.5 text-[10px] uppercase text-gray-400">{t.type}</span>
                                                    </a>
                                                </td>
                                                <td className="py-2 text-right tabular-nums text-white">{fmt(t.plays)}</td>
                                                <td className="py-2 text-right tabular-nums text-gray-400">{fmt(t.viewers)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            ) : <Empty>No plays tracked in this range yet.</Empty>}
                        </Card>
                        <Card title="Most watched (time)" hint="Visible time on each player page">
                            {r.content.watched.length ? (
                                <BarList
                                    rows={r.content.watched.map((w) => ({ name: w.title, visitors: w.visitors, views: Math.round(w.hours * 10) / 10 }))}
                                    label={(x) => x.name}
                                />
                            ) : <Empty>No watch time tracked yet.</Empty>}
                            <p className="mt-2 text-[11px] text-gray-500">&ldquo;Views&rdquo; column = hours watched.</p>
                        </Card>
                        <Card title="Searches" action={<Tabs tabs={[{ id: 'top', label: 'Top searches' }, { id: 'zero', label: 'No results' }]} value={searchTab} onChange={setSearchTab} />} hint="'No results' shows what people want that the catalog doesn't have">
                            <BarList
                                rows={searchTab === 'top' ? r.content.searches : r.content.zeroSearches}
                                extraLabel={searchTab === 'top' ? 'Avg results' : undefined}
                                extraFmt={(v) => String(v)}
                                empty={searchTab === 'top' ? 'No searches yet.' : 'Every search found something. 🎉'}
                                csv={`searches-${searchTab}`}
                            />
                        </Card>
                        <Card title="What people play">
                            <BarList rows={r.content.split} label={(x) => <span className="capitalize">{x.name === 'tv' ? 'TV shows' : x.name === 'movie' ? 'Movies' : x.name}</span>} empty="No plays yet." />
                            {r.content.sports.length > 0 && (
                                <div className="mt-5">
                                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Top live streams</p>
                                    <BarList rows={r.content.sports} />
                                </div>
                            )}
                        </Card>
                    </div>

                    {/* Servers */}
                    <Card title="Video servers" hint="Loads = a server finished loading. Switched away = viewers left it for another server (a sign it didn't play). Crowd reports come from the player's own ok / bailed / timeout signals.">
                        {r.content.servers.length ? (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[720px] text-sm">
                                    <thead className="text-left text-[11px] uppercase tracking-wider text-gray-500">
                                        <tr>
                                            <th className="pb-2 font-medium">Server</th>
                                            <th className="pb-2 text-right font-medium">Loads</th>
                                            <th className="pb-2 text-right font-medium">Titles</th>
                                            <th className="pb-2 text-right font-medium">Switched away</th>
                                            <th className="pb-2 text-right font-medium">Via &ldquo;next&rdquo;</th>
                                            <th className="pb-2 pl-6 font-medium">Crowd reports (ok / bailed / timeout)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {r.content.servers.map((s) => {
                                            const awayRate = s.loads ? s.away / s.loads : 0;
                                            const rep = s.ok + s.bailed + s.timeout;
                                            return (
                                                <tr key={s.slug} className="border-t border-gray-800/70">
                                                    <td className="py-2 text-gray-200">{s.name}</td>
                                                    <td className="py-2 text-right tabular-nums text-white">{fmt(s.loads)}</td>
                                                    <td className="py-2 text-right tabular-nums text-gray-400">{fmt(s.titles)}</td>
                                                    <td className={`py-2 text-right tabular-nums ${awayRate > 0.4 ? 'text-rose-400' : awayRate > 0.2 ? 'text-amber-400' : 'text-emerald-400'}`}>
                                                        {fmt(s.away)} <span className="text-gray-500">({pct(s.away, s.loads)})</span>
                                                    </td>
                                                    <td className="py-2 text-right tabular-nums text-gray-400">{fmt(s.viaNext)}</td>
                                                    <td className="py-2 pl-6">
                                                        {rep ? (
                                                            <div className="flex items-center gap-3">
                                                                <div className="flex h-2 w-40 overflow-hidden rounded-full bg-gray-800">
                                                                    <span className="bg-emerald-500" style={{ width: `${(s.ok / rep) * 100}%` }} />
                                                                    <span className="bg-amber-500" style={{ width: `${(s.bailed / rep) * 100}%` }} />
                                                                    <span className="bg-rose-500" style={{ width: `${(s.timeout / rep) * 100}%` }} />
                                                                </div>
                                                                <span className="text-xs tabular-nums text-gray-400">{s.ok} / {s.bailed} / {s.timeout}</span>
                                                            </div>
                                                        ) : <span className="text-xs text-gray-600">—</span>}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : <Empty>No server activity in this range yet.</Empty>}
                    </Card>

                    {/* Behaviour */}
                    <h2 className="pt-4 text-lg font-semibold text-white">Behaviour</h2>
                    <div className="grid gap-6 lg:grid-cols-2">
                        <Card title="Watch funnel" hint="Sessions reaching each step">
                            <div className="space-y-3">
                                {r.funnel.map((f, i) => {
                                    const top = r.funnel[0].count || 1;
                                    const prevStep = i ? r.funnel[i - 1].count : f.count;
                                    return (
                                        <div key={f.step}>
                                            <div className="mb-1 flex justify-between text-xs">
                                                <span className="text-gray-300">{f.step}</span>
                                                <span className="tabular-nums text-gray-400">
                                                    <span className="font-medium text-white">{fmt(f.count)}</span> · {pct(f.count, top)}
                                                    {i > 0 && <span className="text-gray-500"> ({pct(f.count, prevStep)} of previous)</span>}
                                                </span>
                                            </div>
                                            <div className="h-3 overflow-hidden rounded-full bg-gray-800">
                                                <div className="h-full rounded-full bg-gradient-to-r from-teal-500 to-cyan-400" style={{ width: `${(f.count / top) * 100}%` }} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </Card>
                        <Card title="When people visit" hint={`Pageviews by weekday and hour (${TZ})`}>
                            <Heatmap cells={r.heatmap} />
                        </Card>
                        <Card title="Returning visitors" hint="Weekly cohorts: of visitors first seen in a week, the share who came back in each following week" className="lg:col-span-2">
                            <Retention rows={r.retention} />
                        </Card>
                    </div>

                    {/* Events + people + product */}
                    <div className="grid gap-6 lg:grid-cols-3">
                        <Card title="Events" hint="Custom actions tracked in the apps">
                            <BarList rows={r.events} label={(x) => <code className="text-xs text-gray-200">{x.name}</code>} empty="No events yet." csv="events" />
                        </Card>
                        <Card title="Accounts" className="lg:col-span-2">
                            <p className="mb-4 text-sm text-gray-400">
                                <span className="text-2xl font-bold text-white">{r.people.signedInSessionShare.toFixed(1)}%</span> of sessions were signed in.
                            </p>
                            {r.people.topUsers.length ? (
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[520px] text-sm">
                                        <thead className="text-left text-[11px] uppercase tracking-wider text-gray-500">
                                            <tr><th className="pb-2 font-medium">Most active users</th><th className="pb-2 text-right font-medium">Views</th><th className="pb-2 text-right font-medium">Plays</th><th className="pb-2 text-right font-medium">Watched</th><th className="pb-2 text-right font-medium">Last seen</th></tr>
                                        </thead>
                                        <tbody>
                                            {r.people.topUsers.map((u) => (
                                                <tr key={u.id} className="border-t border-gray-800/70">
                                                    <td className="py-2"><p className="text-gray-200">{u.name || 'Unnamed'}</p><p className="text-xs text-gray-500">{u.email}</p></td>
                                                    <td className="py-2 text-right tabular-nums text-gray-300">{fmt(u.views)}</td>
                                                    <td className="py-2 text-right tabular-nums text-gray-300">{fmt(u.plays)}</td>
                                                    <td className="py-2 text-right tabular-nums text-white">{u.watchHours.toFixed(1)} h</td>
                                                    <td className="py-2 text-right text-xs text-gray-400">{new Date(u.lastSeen).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : <Empty>No signed-in activity in this range.</Empty>}
                        </Card>
                    </div>

                    <Card title="Product activity" hint="Counted from the app's own tables for this range (not from tracking)">
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                            {([
                                ['New accounts', r.product.newUsers, `${fmt(r.product.totalUsers)} total`],
                                ['My List adds', r.product.watchlistAdds, `${fmt(r.product.watchlistTotal)} saved`],
                                ['Continue Watching updates', r.product.continueUpdates],
                                ['Watch rooms created', r.product.rooms],
                                ['Room chat messages', r.product.chat],
                                ['Blog comments', r.product.blogComments],
                                ['Match comments', r.product.matchComments],
                                ['Server reports', r.product.providerReports],
                                ['Language reports', r.product.languageReports],
                            ] as [string, number, string?][]).map(([label, v, sub]) => (
                                <div key={label} className="rounded-xl bg-gray-800/40 p-3">
                                    <p className="text-xs text-gray-400">{label}</p>
                                    <p className="mt-1 text-xl font-bold tabular-nums text-white">{fmt(v)}</p>
                                    {sub && <p className="text-[11px] text-gray-500">{sub}</p>}
                                </div>
                            ))}
                        </div>
                    </Card>
                </div>
            )}
        </div>
    );
}

// ---------------------------------------------------------------- realtime

function LiveCard({ live }: { live?: Live }) {
    return (
        <Card
            title={<span className="flex items-center gap-2"><span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" /></span>Right now</span>}
            hint="Visitors active in the last 5 minutes. Refreshes every 15 seconds."
        >
            {!live ? <div className="h-28 animate-pulse rounded-xl bg-gray-800/40" /> : (
                <div className="grid gap-6 lg:grid-cols-[220px_1fr_1fr_1fr]">
                    <div>
                        <p className="text-5xl font-bold tabular-nums text-white">{live.visitors}</p>
                        <p className="mt-1 text-sm text-gray-400">{live.visitors === 1 ? 'visitor' : 'visitors'} online</p>
                        <div className="mt-3 h-14">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={live.perMinute}>
                                    <Tooltip cursor={{ fill: '#1f2937' }} contentStyle={{ background: '#111827', border: '1px solid #374151', borderRadius: 8, fontSize: 11 }} formatter={(v: number) => [v, 'views']} />
                                    <Bar dataKey="views" fill="#2dd4bf" radius={[2, 2, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                        <p className="text-[11px] text-gray-500">Pageviews per minute, last 30 min</p>
                    </div>
                    <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Watching / viewing</p>
                        {live.pages.length ? (
                            <ul className="space-y-1.5 text-sm">
                                {live.pages.slice(0, 6).map((p) => (
                                    <li key={p.name} className="flex justify-between gap-3">
                                        <span className="truncate text-gray-200" title={p.name}>{p.title && p.title !== 'Riocut' ? p.title : p.name}</span>
                                        <span className="tabular-nums text-white">{p.visitors}</span>
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="text-sm text-gray-500">Nobody right now.</p>}
                    </div>
                    <div>
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">Where & how</p>
                        <ul className="space-y-1.5 text-sm">
                            {live.countries.slice(0, 4).map((c) => (
                                <li key={c.name} className="flex justify-between"><span className="text-gray-200">{c.name === '(none)' ? '🌐 Unknown' : `${flag(c.name)} ${countryName(c.name)}`}</span><span className="tabular-nums text-white">{c.visitors}</span></li>
                            ))}
                            {live.devices.map((d) => (
                                <li key={d.name} className="flex justify-between text-gray-400"><span className="capitalize">{d.name}</span><span className="tabular-nums">{d.visitors}</span></li>
                            ))}
                        </ul>
                    </div>
                    <div className="min-w-0">
                        <p className="mb-2 flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-gray-500"><Activity className="h-3 w-3" /> Activity feed</p>
                        <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs [scrollbar-width:thin]">
                            {live.recent.map((e) => (
                                <li key={e.id} className="flex gap-2">
                                    <span className="shrink-0 tabular-nums text-gray-500">{new Date(e.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                                    <span className="shrink-0">{e.country ? flag(e.country) : '🌐'}</span>
                                    <span className="min-w-0 truncate text-gray-300">
                                        {e.type === 'event'
                                            ? <><span className="text-teal-300">{e.name}</span> {String((e.props as Record<string, unknown> | null)?.title ?? (e.props as Record<string, unknown> | null)?.q ?? '')}</>
                                            : e.path}
                                    </span>
                                </li>
                            ))}
                            {!live.recent.length && <li className="text-gray-500">Quiet for the last 30 minutes.</li>}
                        </ul>
                    </div>
                </div>
            )}
        </Card>
    );
}

// ---------------------------------------------------------------- heatmap & retention

function Heatmap({ cells }: { cells: { d: number; h: number; c: number }[] }) {
    if (!cells.length) return <Empty>No pageviews yet.</Empty>;
    const grid = new Map(cells.map((x) => [`${x.d}-${x.h}`, x.c]));
    const max = Math.max(...cells.map((x) => x.c), 1);
    return (
        <div className="overflow-x-auto">
            <div className="min-w-[520px]">
                {DAYS.map((day, di) => (
                    <div key={day} className="flex items-center gap-1 py-0.5">
                        <span className="w-8 text-[11px] text-gray-500">{day}</span>
                        {Array.from({ length: 24 }, (_, h) => {
                            const c = grid.get(`${di + 1}-${h}`) ?? 0;
                            return <span key={h} title={`${day} ${h}:00 · ${c} views`} className="h-5 flex-1 rounded-[3px]" style={{ background: c ? `rgba(45,212,191,${0.12 + 0.88 * (c / max)})` : '#1f2937' }} />;
                        })}
                    </div>
                ))}
                <div className="ml-9 flex justify-between pt-1 text-[10px] text-gray-500">
                    <span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span>
                </div>
            </div>
        </div>
    );
}

function Retention({ rows }: { rows: Report['retention'] }) {
    if (!rows.length) return <Empty>Needs at least a week of visitors.</Empty>;
    const cols = Math.max(...rows.map((r) => r.weeks.length));
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs">
                <thead className="text-gray-500">
                    <tr>
                        <th className="pb-2 text-left font-medium">First visit (week of)</th>
                        <th className="pb-2 text-right font-medium">Visitors</th>
                        {Array.from({ length: cols }, (_, i) => <th key={i} className="pb-2 text-center font-medium">{i === 0 ? 'Week 0' : `+${i}`}</th>)}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.cohort}>
                            <td className="py-1 text-gray-300">{new Date(r.cohort + 'T00:00').toLocaleDateString([], { month: 'short', day: 'numeric' })}</td>
                            <td className="py-1 pr-2 text-right tabular-nums text-white">{fmt(r.size)}</td>
                            {Array.from({ length: cols }, (_, i) => {
                                if (i >= r.weeks.length) return <td key={i} />;
                                const share = r.size ? r.weeks[i] / r.size : 0;
                                return (
                                    <td key={i} className="p-0.5">
                                        <div className="rounded py-1.5 text-center tabular-nums text-white" style={{ background: `rgba(45,212,191,${i === 0 ? 0.5 : 0.08 + share * 0.9})` }} title={`${r.weeks[i]} visitors`}>
                                            {i === 0 ? '100%' : `${Math.round(share * 100)}%`}
                                        </div>
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
