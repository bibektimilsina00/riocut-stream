'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, Ban, Copy, Download, ExternalLink, Filter, Info, Link2, MessageSquare, Power, RefreshCw, Search, Server, Star, User, X } from 'lucide-react';
import { ActionMenu, Button, Dialog, Field, IconButton, Input, PageHeader, Panel, Select, Spinner, Switch, api, useConfirm, type MenuItem } from '@/components/ui';
import Sessions from '@/components/admin/analytics/Sessions';
import { SITES, siteFor } from '@/lib/sites';
import { BarList, Delta, Tabs, countryName, downloadCsv, flag, fmt, fmtDur, languageName, type BarRow } from '@/components/admin/analytics/parts';

// ---------------------------------------------------------------- types (mirror lib/analytics.ts)

type Kpis = {
    visitors: number; newVisitors: number; pageviews: number; sessions: number; bounceRate: number; avgSessionSec: number;
    avgPageSec: number; viewsPerSession: number; plays: number; playRate: number; watchHours: number; searches: number; signedInUsers: number;
};
type Point = { t: string; pageviews: number; visitors: number; sessions: number; plays: number; signups: number };
type Note = { id: string; at: string; text: string; by: string | null; auto: boolean };
type Report = {
    range: { from: string; to: string; tz: string };
    kpis: { current: Kpis; previous: Kpis };
    timeseries: { unit: 'hour' | 'day' | 'week'; points: Point[]; previous: Point[] };
    annotations: Note[];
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
    speed: { metrics: { metric: string; p75: number; samples: number; good: number; poor: number }[]; pages: { page: string; p75: number; samples: number }[] };
};
type Live = {
    visitors: number; views: number;
    pages: { name: string; title: string | null; visitors: number }[];
    countries: BarRow[]; devices: BarRow[]; apps: BarRow[];
    perMinute: { t: string; views: number }[];
    recent: { id: string; createdAt: string; app: string; type: string; name: string | null; path: string; title: string | null; country: string | null; device: string | null; props: Record<string, unknown> | null }[];
};

const RANGES = [
    { id: '24h', label: 'Last 24 hours' }, { id: '7d', label: 'Last 7 days' }, { id: '30d', label: 'Last 30 days' },
    { id: '90d', label: 'Last 90 days' }, { id: '12m', label: 'Last 12 months' }, { id: 'custom', label: 'Custom range' },
] as const;
const APPS = [{ id: '', label: 'All sites' }, { id: 'movies', label: 'Movies' }, { id: 'sports', label: 'Sports' }, { id: 'tv', label: 'TV' }, { id: 'blog', label: 'Blog' }] as const;
const VIEWS = [{ id: 'overview', label: 'Overview' }, { id: 'live', label: 'Realtime' }, { id: 'content', label: 'Content' }, { id: 'audience', label: 'Audience' }, { id: 'behaviour', label: 'Behaviour' }, { id: 'sessions', label: 'Sessions' }, { id: 'speed', label: 'Speed' }] as const;
type View = (typeof VIEWS)[number]['id'];
type Metric = 'visitors' | 'pageviews' | 'sessions' | 'plays' | 'watch';
const FILTER_LABEL: Record<string, string> = {
    path: 'Page', referrer: 'Referrer', country: 'Country', device: 'Device', browser: 'Browser', os: 'OS',
    language: 'Language', utmSource: 'UTM source', utmMedium: 'UTM medium', utmCampaign: 'UTM campaign', screen: 'Screen',
};
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TZ = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC';
const AXIS = { stroke: '#6b6b72', fontSize: 11, tickLine: false, axisLine: false } as const;
const TIP = { contentStyle: { background: '#1a1a1c', border: '1px solid #323237', borderRadius: 8, fontSize: 12, padding: '6px 10px' }, labelStyle: { color: '#8b8b92', marginBottom: 2 }, itemStyle: { color: '#ededef' } };

const at = (t: string) => new Date(/T\d\d:\d\d$/.test(t) || /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(t) ? t.replace(' ', 'T') + ':00' : t);
const APP_LABEL: Record<string, string> = { movies: 'Movies', sports: 'Sports', tv: 'TV', blog: 'Blog' };
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—');
const tick = (t: string, unit: 'hour' | 'day' | 'week') => { const d = new Date(t + ':00'); return unit === 'hour' ? d.toLocaleTimeString([], { hour: 'numeric' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };


function Hint({ text }: { text: string }) {
    return <span title={text} className="text-fg-4 hover:text-fg-2"><Info className="h-3.5 w-3.5" /></span>;
}

function Section({ title, hint, actions, children, className = '', padded = true }: { title: string; hint?: string; actions?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
    return <Panel className={className} padded={padded} title={<span className="flex items-center gap-1.5">{title}{hint && <Hint text={hint} />}</span>} actions={actions}>{children}</Panel>;
}

export default function AnalyticsPage() {
    return <Suspense fallback={<div className="grid h-64 place-items-center"><Spinner /></div>}><Analytics /></Suspense>;
}

const copy = (text: string, what = 'Copied') => navigator.clipboard.writeText(text).then(() => toast.success(what), () => toast.error('Could not copy'));

function Analytics() {
    const router = useRouter();
    const pathname = usePathname();
    const sp = useSearchParams();
    // Range, site and filters live in the URL so a view can be shared or bookmarked.
    const range = (RANGES.find((x) => x.id === sp.get('range'))?.id ?? '30d') as (typeof RANGES)[number]['id'];
    const app = sp.get('app') ?? '';
    const custom = { from: sp.get('from') ?? '', to: sp.get('to') ?? '' };
    const filters = useMemo(() => Object.fromEntries([...sp.entries()].filter(([k]) => k.startsWith('f.')).map(([k, v]) => [k.slice(2), v])), [sp]);
    const setQuery = useCallback((patch: Record<string, string | null>) => {
        const n = new URLSearchParams(sp.toString());
        for (const [k, v] of Object.entries(patch)) { if (v) n.set(k, v); else n.delete(k); }
        router.replace(`${pathname}?${n}`, { scroll: false });
    }, [sp, router, pathname]);
    const setFilter = (k: string, v: string | null) => setQuery({ [`f.${k}`]: v });
    const clearFilters = () => setQuery(Object.fromEntries(Object.keys(filters).map((k) => [`f.${k}`, null])));

    const params = useMemo(() => {
        const p = new URLSearchParams({ range, tz: TZ });
        if (range === 'custom' && custom.from && custom.to) {
            p.set('from', new Date(custom.from + 'T00:00').toISOString());
            p.set('to', new Date(custom.to + 'T23:59:59').toISOString());
        } else if (range === 'custom') p.set('range', '30d');
        if (app) p.set('app', app);
        for (const [k, v] of Object.entries(filters)) p.set(`f.${k}`, v);
        return p.toString();
    }, [range, custom.from, custom.to, app, filters]);

    const report = useQuery({ queryKey: ['admin', 'analytics', params], queryFn: () => api<Report>(`/api/admin/analytics?${params}`), placeholderData: keepPreviousData, refetchInterval: 5 * 60_000 });
    const live = useQuery({ queryKey: ['admin', 'analytics', 'live', app], queryFn: () => api<Live>(`/api/admin/analytics/realtime${app ? `?app=${app}` : ''}`), refetchInterval: 15_000 });
    const r = report.data;
    const pick = (key: string) => (name: string) => setFilter(key, name === 'Direct / none' ? '(none)' : name);

    // Tabs follow the scroll position; clicking a tab scrolls to its section.
    const [active, setActive] = useState<View>('overview');
    const nav = useRef<HTMLElement>(null);
    const lock = useRef(0); // while a tab-click scroll runs, keep the clicked tab active
    // The bar is sticky, so measure from the top of the scroll area + bar height, not its current position.
    const line = (main: HTMLElement) => main.getBoundingClientRect().top + (nav.current?.offsetHeight ?? 0);
    useEffect(() => {
        const main = nav.current?.closest('main');
        if (!main) return;
        const onScroll = () => {
            if (Date.now() < lock.current) return;
            const y = line(main) + 32;
            let cur: View = 'overview';
            for (const v of VIEWS) { const el = document.getElementById(`a-${v.id}`); if (el && el.getBoundingClientRect().top <= y) cur = v.id; }
            if (main.scrollTop + main.clientHeight >= main.scrollHeight - 4) cur = VIEWS[VIEWS.length - 1].id;
            setActive(cur);
        };
        main.addEventListener('scroll', onScroll, { passive: true });
        return () => main.removeEventListener('scroll', onScroll);
    }, [r]);
    const go = (v: View) => {
        const main = nav.current?.closest('main'), el = document.getElementById(`a-${v}`);
        if (!main || !el) return;
        setActive(v);
        lock.current = Date.now() + 900;
        main.scrollTo({ top: v === 'overview' ? 0 : main.scrollTop + el.getBoundingClientRect().top - line(main) - 16, behavior: 'smooth' });
    };
    // ?view=content (links from Home) jumps to that section once the report has rendered
    const jumped = useRef(false);
    useEffect(() => {
        const v = VIEWS.find((x) => x.id === sp.get('view'))?.id;
        if (!r || !v || jumped.current) return;
        jumped.current = true;
        requestAnimationFrame(() => go(v));
    }, [r]); // eslint-disable-line react-hooks/exhaustive-deps

    const exportReport = () => {
        if (!r) return;
        const c = r.kpis.current;
        downloadCsv(`riocut-analytics-${range}`, ['time', 'visitors', 'pageviews', 'sessions', 'plays', 'signups'], [
            ...r.timeseries.points.map((p) => [p.t, p.visitors, p.pageviews, p.sessions, p.plays, p.signups]),
            [], ['total', c.visitors, c.pageviews, c.sessions, c.plays, ''],
        ] as (string | number)[][]);
    };

    return (
        <>
            <PageHeader
                title="Analytics"
                description={`First-party, cookie-free tracking across every Riocut site. Times in ${TZ}.`}
                actions={<>
                    <button onClick={() => go('live')} className="flex h-8 items-center gap-2 rounded-md px-2 text-13 text-fg-2 hover:bg-raised-hover">
                        <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative h-2 w-2 rounded-full bg-emerald-400" /></span>
                        <span className="tabular-nums">{live.data?.visitors ?? '—'}</span> online
                    </button>
                    <Select value={app} onChange={(e) => setQuery({ app: e.target.value || null })} className="w-auto" aria-label="Site">
                        {APPS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                    </Select>
                    <Select value={range} onChange={(e) => setQuery({ range: e.target.value === '30d' ? null : e.target.value })} className="w-auto" aria-label="Date range">
                        {RANGES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </Select>
                    {range === 'custom' && (
                        <div className="flex items-center gap-1 text-xs text-fg-3">
                            <Input type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => setQuery({ from: e.target.value || null })} className="w-auto [color-scheme:dark]" aria-label="From" />
                            –
                            <Input type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => setQuery({ to: e.target.value || null })} className="w-auto [color-scheme:dark]" aria-label="To" />
                        </div>
                    )}
                    <IconButton label="Refresh" onClick={() => { report.refetch(); live.refetch(); }} className="h-8 w-8 border border-line bg-raised">
                        <RefreshCw className={`h-3.5 w-3.5 ${report.isFetching ? 'animate-spin' : ''}`} />
                    </IconButton>
                    <ActionMenu label="More" className="h-8 w-8 border border-line bg-raised" items={[
                        { label: 'Copy link to this view', icon: <Link2 />, onClick: () => copy(window.location.href, 'Link copied') },
                        { label: 'Export traffic (CSV)', icon: <Download />, onClick: exportReport, disabled: !r },
                        'divider',
                        { label: 'Clear filters', icon: <X />, onClick: clearFilters, disabled: !Object.keys(filters).length },
                    ]} />
                </>}
            />

            <nav ref={nav} className="sticky top-0 z-20 -mx-4 -mt-2 mb-5 flex gap-5 overflow-x-auto border-b border-line bg-panel px-4 pt-2 md:-mx-8 md:px-8">
                {VIEWS.map((v) => (
                    <button key={v.id} onClick={() => go(v.id)} className={`-mb-px shrink-0 border-b-2 pb-2.5 text-13 font-medium transition ${active === v.id ? 'border-fg text-fg' : 'border-transparent text-fg-3 hover:text-fg'}`}>{v.label}</button>
                ))}
                {Object.keys(filters).length > 0 && (
                    <div className="ml-auto flex shrink-0 items-center gap-1.5 pb-2">
                        {Object.entries(filters).map(([k, v]) => (
                            <button key={k} onClick={() => setFilter(k, null)} className="flex h-6 items-center gap-1.5 rounded border border-line bg-raised px-2 text-xs text-fg-2 hover:bg-raised-hover">
                                <span className="text-fg-4">{FILTER_LABEL[k] ?? k} is</span>
                                {k === 'country' && v !== '(none)' ? `${flag(v)} ${countryName(v)}` : v}
                                <X className="h-3 w-3 text-fg-4" />
                            </button>
                        ))}
                    </div>
                )}
            </nav>

            {report.isError && <p className="mb-4 rounded-lg border border-line bg-raised px-3 py-2 text-13 text-fg-2"><span className="mr-2 inline-block h-1.5 w-1.5 rounded-full bg-red-400" />Couldn&apos;t load analytics. {(report.error as Error)?.message}</p>}

            {!r ? <div className="grid h-64 place-items-center"><Spinner /></div> : (
                <div className={`space-y-10 pb-24 transition-opacity ${report.isFetching ? 'opacity-60' : ''}`}>
                    <Block id="overview"><Overview r={r} pick={pick} app={app} /></Block>
                    <Block id="live" title="Realtime"><Realtime live={live.data} app={app} /></Block>
                    <Block id="content" title="Content"><Content r={r} /></Block>
                    <Block id="audience" title="Audience"><Audience r={r} pick={pick} /></Block>
                    <Block id="behaviour" title="Behaviour"><Behaviour r={r} /></Block>
                    <Block id="sessions" title="Sessions and journeys"><Sessions params={params} /></Block>
                    <Block id="speed" title="Speed"><Speed data={r.speed} app={app} /></Block>
                </div>
            )}
        </>
    );
}

function Block({ id, title, children }: { id: View; title?: string; children: ReactNode }) {
    return (
        <section id={`a-${id}`} className="space-y-4">
            {title && <h2 className="text-sm font-semibold text-fg">{title}</h2>}
            {children}
        </section>
    );
}

// ---------------------------------------------------------------- overview

function Overview({ r, pick, app }: { r: Report; pick: (k: string) => (n: string) => void; app: string }) {
    const showSites = !app;
    const [metric, setMetric] = useState<Metric>('visitors');
    const [pagesTab, setPagesTab] = useState<'pages' | 'entry' | 'exit'>('pages');
    const [srcTab, setSrcTab] = useState<'referrers' | 'utmSource' | 'utmCampaign'>('referrers');
    const c = r.kpis.current, p = r.kpis.previous;
    const cells: { id: Metric; label: string; value: string; cur: number; prev: number }[] = [
        { id: 'visitors', label: 'Visitors', value: fmt(c.visitors), cur: c.visitors, prev: p.visitors },
        { id: 'pageviews', label: 'Pageviews', value: fmt(c.pageviews), cur: c.pageviews, prev: p.pageviews },
        { id: 'sessions', label: 'Sessions', value: fmt(c.sessions), cur: c.sessions, prev: p.sessions },
        { id: 'plays', label: 'Video plays', value: fmt(c.plays), cur: c.plays, prev: p.plays },
        { id: 'watch', label: 'Watch time', value: `${fmt(c.watchHours)} h`, cur: c.watchHours, prev: p.watchHours },
    ];
    const key = metric === 'watch' ? 'visitors' : metric; // watch time has no series; its cell is not selectable
    const [compare, setCompare] = useState(true);
    // Notes snap to the chart bucket they fall in.
    const notesByT = useMemo(() => {
        const m = new Map<string, Note[]>();
        const pts = r.timeseries.points;
        for (const n of r.annotations) {
            const d = new Date(n.at);
            let t: string | undefined;
            for (const pt of pts) { if (at(pt.t) <= d) t = pt.t; else break; }
            if (t) m.set(t, [...(m.get(t) ?? []), n]);
        }
        return m;
    }, [r]);
    // Chips under the chart: newest 8, same text on the same day shown once.
    const chips = useMemo(() => {
        const seen = new Set<string>();
        return [...r.annotations].reverse().filter((n) => { const k = n.text + n.at.slice(0, 10); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8).reverse();
    }, [r]);
    const data = r.timeseries.points.map((pt, i) => ({ t: pt.t, cur: pt[key], prev: r.timeseries.previous?.[i]?.[key] ?? null, notes: notesByT.get(pt.t) ?? [] }));
    const qc = useQueryClient();
    const [noteAt, setNoteAt] = useState<Date | null>(null);
    const [noteText, setNoteText] = useState('');
    const addNote = useMutation({
        mutationFn: () => api('/api/admin/analytics/annotations', { method: 'POST', json: { at: noteAt?.toISOString(), text: noteText } }),
        onSuccess: () => { toast.success('Note added'); setNoteAt(null); setNoteText(''); qc.invalidateQueries({ queryKey: ['admin', 'analytics'] }); },
        onError: (e: Error) => toast.error(e.message),
    });
    const delNote = useMutation({
        mutationFn: (id: string) => api(`/api/admin/analytics/annotations?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'analytics'] }),
    });
    const secondary: [string, string, number, number, boolean?, string?][] = [
        ['New visitors', fmt(c.newVisitors), c.newVisitors, p.newVisitors, false, 'First visit ever falls in this range'],
        ['Bounce rate', `${c.bounceRate.toFixed(1)}%`, c.bounceRate, p.bounceRate, true, 'Sessions with a single pageview'],
        ['Avg session', fmtDur(c.avgSessionSec), c.avgSessionSec, p.avgSessionSec],
        ['Pages / session', c.viewsPerSession.toFixed(1), c.viewsPerSession, p.viewsPerSession],
        ['Play rate', `${c.playRate.toFixed(1)}%`, c.playRate, p.playRate, false, 'Sessions that started at least one video'],
        ['Signed-in users', fmt(c.signedInUsers), c.signedInUsers, p.signedInUsers],
    ];

    return (
        <>
            <section className="overflow-hidden rounded-xl border border-line bg-raised/50">
                <div className="grid grid-cols-2 border-b border-line sm:grid-cols-5">
                    {cells.map((m) => (
                        <button key={m.id} onClick={() => setMetric(m.id)} disabled={m.id === 'watch'} title={m.id === 'watch' ? 'Visible time on player pages' : undefined} className={`relative disabled:cursor-default border-line px-4 py-3 text-left transition sm:border-r sm:last:border-r-0 ${metric === m.id ? 'bg-raised-hover' : 'enabled:hover:bg-raised-hover/50'}`}>
                            {metric === m.id && <span className="absolute inset-x-0 top-0 h-0.5 bg-accent" />}
                            <p className="text-xs text-fg-3">{m.label}</p>
                            <div className="mt-1 flex items-baseline gap-2">
                                <span className="text-xl font-semibold tabular-nums text-fg">{m.value}</span>
                                <Delta cur={m.cur} prev={m.prev} />
                            </div>
                        </button>
                    ))}
                </div>
                <div className="flex items-center gap-4 px-4 pt-3 text-xs text-fg-4">
                    <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded bg-accent" />This period</span>
                    {compare && <span className="flex items-center gap-1.5"><span className="w-3 border-t border-dashed border-fg-4" />Previous period</span>}
                    <label className="ml-auto flex items-center gap-2"><Switch label="Compare with previous period" checked={compare} onChange={setCompare} />Compare</label>
                    <button onClick={() => setNoteAt(new Date())} className="text-fg-3 hover:text-fg">+ Add note</button>
                </div>
                <div className="h-64 px-2 pb-2 pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data} margin={{ left: -8, right: 12, top: 10 }}>
                            <CartesianGrid stroke="#222225" vertical={false} />
                            <XAxis dataKey="t" tickFormatter={(t) => tick(t, r.timeseries.unit)} {...AXIS} minTickGap={32} />
                            <YAxis {...AXIS} allowDecimals={false} tickFormatter={fmt} width={44} />
                            <Tooltip cursor={{ stroke: '#323237' }} content={({ active, payload, label }) => {
                                if (!active || !payload?.length) return null;
                                const row = payload[0].payload as (typeof data)[number];
                                return (
                                    <div className="max-w-[260px] rounded-lg border border-[#323237] bg-[#1a1a1c] px-2.5 py-1.5 text-xs">
                                        <p className="mb-0.5 text-[#8b8b92]">{at(String(label)).toLocaleString([], r.timeseries.unit === 'hour' ? { weekday: 'short', hour: 'numeric', minute: '2-digit' } : { weekday: 'short', month: 'short', day: 'numeric' })}</p>
                                        <p className="text-fg">{cells.find((x) => x.id === key)?.label} <span className="tabular-nums">{row.cur.toLocaleString()}</span></p>
                                        {compare && row.prev != null && <p className="text-fg-3">Previous <span className="tabular-nums">{row.prev.toLocaleString()}</span> <Delta cur={row.cur} prev={row.prev} /></p>}
                                        {row.notes.map((n) => <p key={n.id} className="mt-1 border-t border-line pt-1 text-fg-2">● {n.text}</p>)}
                                    </div>
                                );
                            }} />
                            {notesByT.size > 0 && [...notesByT.keys()].map((t) => <ReferenceLine key={t} x={t} stroke="#3a3a40" strokeDasharray="2 3" label={{ value: '●', position: 'top', fill: '#8b8b92', fontSize: 9 }} />)}
                            {compare && <Area type="monotone" dataKey="prev" stroke="#5a5a62" strokeWidth={1} strokeDasharray="3 3" fill="transparent" dot={false} activeDot={false} isAnimationActive={false} />}
                            <Area type="monotone" dataKey="cur" stroke="#2dd4bf" strokeWidth={1.5} fill="transparent" activeDot={{ r: 3, strokeWidth: 0, fill: '#2dd4bf' }} />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                {r.annotations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 border-t border-line px-4 py-2">
                        {chips.map((n) => (
                            <span key={n.id} className="group flex h-6 max-w-[320px] items-center gap-1.5 rounded border border-line px-2 text-xs text-fg-3" title={`${new Date(n.at).toLocaleString()}${n.by ? ` · ${n.by}` : ''}`}>
                                <span className="whitespace-nowrap text-fg-4">{new Date(n.at).toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
                                <span className="truncate">{n.text}</span>
                                <button aria-label={n.auto ? 'Hide note' : 'Delete note'} title={n.auto ? 'Hide from the chart (stays in the audit log)' : 'Delete note'} onClick={() => delNote.mutate(n.id)}
                                    className="-mr-1 grid h-4 w-4 shrink-0 place-items-center rounded text-fg-4 opacity-0 transition-opacity hover:bg-raised-hover hover:text-fg focus:opacity-100 group-hover:opacity-100"><X className="h-3 w-3" /></button>
                            </span>
                        ))}
                    </div>
                )}
                <Dialog open={!!noteAt} onClose={() => setNoteAt(null)} title="Add a note to the chart" description="Mark launches, big matches or outages so spikes explain themselves. Changes made in the admin are marked automatically."
                    footer={<><Button variant="ghost" onClick={() => setNoteAt(null)}>Cancel</Button><Button variant="primary" disabled={!noteText.trim()} loading={addNote.isPending} onClick={() => addNote.mutate()}>Add note</Button></>}>
                    <div className="space-y-4">
                        <Field label="When"><Input type="datetime-local" value={noteAt ? localInput(noteAt) : ''} onChange={(e) => setNoteAt(new Date(e.target.value))} className="[color-scheme:dark]" /></Field>
                        <Field label="Note"><Input value={noteText} onChange={(e) => setNoteText(e.target.value)} maxLength={140} placeholder="IPL final" autoFocus /></Field>
                    </div>
                </Dialog>
                <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-3 lg:grid-cols-6">
                    {secondary.map(([label, value, cur, prev, invert, hint]) => (
                        <div key={label} className="border-line px-4 py-2.5 lg:border-r lg:last:border-r-0" title={hint}>
                            <dt className="truncate text-xs text-fg-3">{label}</dt>
                            <dd className="mt-0.5 flex items-baseline gap-1.5 whitespace-nowrap text-13 tabular-nums text-fg">{value}<Delta cur={cur} prev={prev} invert={invert} /></dd>
                        </div>
                    ))}
                </dl>
            </section>

            <div className="grid gap-4 lg:grid-cols-2">
                <Section title="Pages" actions={<Tabs tabs={[{ id: 'pages', label: 'Top' }, { id: 'entry', label: 'Entry' }, { id: 'exit', label: 'Exit' }]} value={pagesTab} onChange={setPagesTab} />}>
                    <BarList rows={r.breakdown[pagesTab]} onPick={pick('path')} extraLabel={pagesTab === 'pages' ? 'Avg time' : undefined} extraFmt={fmtDur} csv={`pages-${pagesTab}`}
                        actions={(x) => <ActionMenu items={[{ label: 'Filter by this page', icon: <Filter />, onClick: () => pick('path')(x.name) }, { label: 'Open page', icon: <ExternalLink />, href: siteFor(x.name, app), external: true }, { label: 'Copy path', icon: <Copy />, onClick: () => copy(x.name) }]} />} />
                </Section>
                <Section title="Sources" hint="Links between Riocut sites are not counted as referrals." actions={<Tabs tabs={[{ id: 'referrers', label: 'Referrers' }, { id: 'utmSource', label: 'UTM' }, { id: 'utmCampaign', label: 'Campaigns' }]} value={srcTab} onChange={setSrcTab} />}>
                    <BarList rows={r.breakdown[srcTab]} metric="visitors" onPick={pick(srcTab === 'referrers' ? 'referrer' : srcTab)} csv={`sources-${srcTab}`}
                        label={(x) => srcTab === 'referrers' && x.name !== 'Direct / none' ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <span className="flex items-center gap-2"><img src={`https://icons.duckduckgo.com/ip3/${x.name}.ico`} alt="" className="h-3.5 w-3.5 rounded-sm" loading="lazy" />{x.name}</span>
                        ) : x.name}
                        empty={srcTab === 'referrers' ? 'No visits yet.' : 'No tagged links yet. Add ?utm_source=… to links you share.'}
                        actions={(x) => x.name === 'Direct / none' ? null : <ActionMenu items={[{ label: 'Filter by this', icon: <Filter />, onClick: () => pick(srcTab === 'referrers' ? 'referrer' : srcTab)(x.name) }, ...(srcTab === 'referrers' ? [{ label: `Open ${x.name}`, icon: <ExternalLink />, href: `https://${x.name}`, external: true }] : [])]} />} />
                </Section>
                <Section title="Countries">
                    <BarList rows={r.breakdown.countries} metric="visitors" onPick={pick('country')} label={(x) => <span>{flag(x.name)}&nbsp; {countryName(x.name)}</span>} csv="countries" empty="No country data yet (it comes from Cloudflare)." />
                </Section>
                <Section title="Devices">
                    <BarList rows={r.breakdown.devices} metric="visitors" onPick={pick('device')} label={(x) => <span className="capitalize">{x.name}</span>} />
                    {showSites && r.breakdown.apps.length > 1 && (
                        <div className="mt-4 border-t border-line pt-3">
                            <p className="mb-1 px-2 text-xs font-medium text-fg-3">Sites</p>
                            <BarList rows={r.breakdown.apps} metric="visitors" label={(x) => APP_LABEL[x.name] ?? x.name} />
                        </div>
                    )}
                </Section>
            </div>
        </>
    );
}

// ---------------------------------------------------------------- realtime

function Realtime({ live, app }: { live?: Live; app: string }) {
    if (!live) return <div className="grid h-64 place-items-center"><Spinner /></div>;
    return (
        <div className="space-y-4">
            <section className="grid overflow-hidden rounded-xl border border-line bg-raised/50 lg:grid-cols-[260px_1fr]">
                <div className="border-line p-4 lg:border-r">
                    <p className="flex items-center gap-2 text-xs text-fg-3"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Online now</p>
                    <p className="mt-1 text-4xl font-semibold tabular-nums text-fg">{live.visitors}</p>
                    <p className="mt-1 text-xs text-fg-4">Active in the last 5 minutes · {live.views} pageviews</p>
                </div>
                <div className="h-36 p-3">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={live.perMinute} margin={{ left: -24, right: 4, top: 4 }}>
                            <XAxis dataKey="t" tickFormatter={(t) => at(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} {...AXIS} minTickGap={40} />
                            <YAxis {...AXIS} allowDecimals={false} width={40} />
                            <Tooltip {...TIP} cursor={{ fill: '#222225' }} labelFormatter={(t) => at(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} formatter={(v: number) => [v, 'Pageviews']} />
                            <Bar dataKey="views" fill="#3a3a40" activeBar={{ fill: '#2dd4bf' }} radius={[2, 2, 0, 0]} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </section>
            <div className="grid gap-4 lg:grid-cols-3">
                <Section title="Active pages" className="lg:col-span-2">
                    <BarList rows={live.pages.map((p) => ({ name: p.name, visitors: p.visitors, views: p.visitors }))} label={(x) => { const t = live.pages.find((p) => p.name === x.name)?.title; return t && t !== 'Riocut' ? t : x.name; }} metric="visitors" hideVisitors valueLabel="Now" empty="Nobody right now."
                        actions={(x) => <ActionMenu items={[{ label: 'Open page', icon: <ExternalLink />, href: siteFor(x.name, app), external: true }]} />} />
                </Section>
                <Section title="Where">
                    <BarList rows={live.countries} metric="visitors" hideVisitors valueLabel="Now" label={(c) => c.name === '(none)' ? 'Unknown' : <span>{flag(c.name)}&nbsp; {countryName(c.name)}</span>} empty="Nobody right now." />
                </Section>
            </div>
            <Section title="Activity" hint="Last 30 minutes" padded={false}>
                {live.recent.length ? (
                    <ul className="max-h-96 divide-y divide-line overflow-y-auto text-13">
                        {live.recent.map((e) => (
                            <li key={e.id} className="flex items-center gap-3 px-4 py-2">
                                <span className="w-16 shrink-0 text-xs tabular-nums text-fg-4">{new Date(e.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                                <span className="w-5 shrink-0 text-center">{e.country ? flag(e.country) : '·'}</span>
                                <span className="w-14 shrink-0 text-xs text-fg-4">{APP_LABEL[e.app] ?? e.app}</span>
                                <span className="min-w-0 truncate text-fg-2">
                                    {e.type === 'event' ? <><span className="text-fg">{e.name}</span> <span className="text-fg-3">{String(e.props?.title ?? e.props?.q ?? e.props?.match ?? '')}</span></> : (e.title && e.title !== 'Riocut' ? e.title : e.path)}
                                </span>
                                {e.type !== 'event' && <code className="ml-auto hidden shrink-0 truncate text-2xs text-fg-4 md:block">{e.path}</code>}
                            </li>
                        ))}
                    </ul>
                ) : <p className="py-10 text-center text-13 text-fg-4">Quiet for the last 30 minutes.</p>}
            </Section>
        </div>
    );
}

// ---------------------------------------------------------------- content

const th = 'px-4 py-2 text-left text-2xs font-medium uppercase tracking-wide text-fg-4';
const td = 'px-4 py-2 text-13';

type Provider = { id: string; slug: string; name: string; isEnabled: boolean; isDefault: boolean };

function Content({ r }: { r: Report }) {
    const [searchTab, setSearchTab] = useState<'top' | 'zero'>('top');
    const qc = useQueryClient();
    const [confirm, confirmNode] = useConfirm();
    const { data: prov } = useQuery({ queryKey: ['admin', 'video-providers'], queryFn: () => api<{ providers: Provider[] }>('/api/admin/content/sources') });
    const bySlug = new Map((prov?.providers ?? []).map((p) => [p.slug, p]));
    const done = () => qc.invalidateQueries({ queryKey: ['admin', 'video-providers'] });
    const patch = useMutation({
        mutationFn: ({ id, body }: { id: string; body: Record<string, unknown>; msg: string }) => api(`/api/admin/content/sources/${id}`, { method: 'PATCH', json: body }),
        onSuccess: (_r, v) => toast.success(v.msg), onError: (e: Error) => toast.error(e.message), onSettled: done,
    });
    const test = useMutation({
        mutationFn: (id: string) => api<{ status: string; ms: number }>(`/api/admin/content/sources/${id}/test`, { method: 'POST' }),
        onSuccess: (x) => (x.status === 'offline' ? toast.error('Server did not respond') : toast.success(`Responded in ${x.ms} ms`)), onError: (e: Error) => toast.error(e.message), onSettled: done,
    });
    const serverMenu = (slug: string): MenuItem[] => {
        const p = bySlug.get(slug);
        if (!p) return [{ label: 'Manage movie servers', icon: <Server />, href: '/admin/content' }];
        return [
            { label: 'Test now', icon: <Activity />, onClick: () => test.mutate(p.id) },
            { label: p.isDefault ? 'Default server' : 'Make default', icon: <Star />, disabled: p.isDefault || !p.isEnabled, onClick: () => patch.mutate({ id: p.id, body: { isDefault: true }, msg: `${p.name} is now the default` }) },
            { label: p.isEnabled ? 'Disable' : 'Enable', icon: <Power />, danger: p.isEnabled, disabled: p.isDefault && p.isEnabled,
                onClick: async () => { if (!p.isEnabled || await confirm({ title: `Disable ${p.name}?`, body: 'Viewers stop being offered this server right away.', action: 'Disable', danger: true })) patch.mutate({ id: p.id, body: { isEnabled: !p.isEnabled }, msg: `${p.name} ${p.isEnabled ? 'disabled' : 'enabled'}` }); } },
            'divider',
            { label: 'Manage movie servers', icon: <Server />, href: '/admin/content' },
        ];
    };
    return (
        <>
            {confirmNode}
            <div className="grid gap-4 lg:grid-cols-2">
                <Section title="Most played" hint="Distinct sessions where a server loaded the title" padded={false}>
                    {r.content.titles.length ? (
                        <table className="w-full">
                            <thead className="border-b border-line"><tr><th className={th}>Title</th><th className={`${th} text-right`}>Plays</th><th className={`${th} text-right`}>Viewers</th><th className="w-10" /></tr></thead>
                            <tbody className="divide-y divide-line">
                                {r.content.titles.slice(0, 10).map((t, i) => (
                                    <tr key={`${t.type}-${t.id}`} className="hover:bg-raised-hover">
                                        <td className={td}>
                                            <Link href={`/admin/titles/${t.type}/${t.id}`} className="flex items-center gap-3 text-fg-2 hover:text-fg">
                                                <span className="w-4 text-right text-xs tabular-nums text-fg-4">{i + 1}</span>
                                                <span className="truncate">{t.title}</span>
                                                <span className="rounded border border-line px-1 text-2xs uppercase text-fg-4">{t.type}</span>
                                            </Link>
                                        </td>
                                        <td className={`${td} text-right tabular-nums text-fg`}>{fmt(t.plays)}</td>
                                        <td className={`${td} text-right tabular-nums text-fg-3`}>{fmt(t.viewers)}</td>
                                        <td className="pr-2"><ActionMenu items={[
                                            { label: 'Details', icon: <Info />, href: `/admin/titles/${t.type}/${t.id}` },
                                            { label: 'Open on Riocut', icon: <ExternalLink />, href: `${SITES.movies}/${t.type}/${t.id}`, external: true },
                                            { label: 'Open on TMDB', icon: <ExternalLink />, href: `https://www.themoviedb.org/${t.type}/${t.id}`, external: true },
                                            { label: 'Write a post about it', icon: <MessageSquare />, href: `/admin/blog/new?media=${t.type}:${t.id}&title=${encodeURIComponent(t.title)}` },
                                        ]} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : <p className="py-10 text-center text-13 text-fg-4">No plays in this range yet.</p>}
                </Section>
                <Section title="Most watched" hint="Visible time on each player page">
                    <BarList rows={r.content.watched.map((w) => ({ name: w.path, visitors: w.visitors, views: Math.round(w.hours * 10) / 10 }))} label={(x) => r.content.watched.find((w) => w.path === x.name)?.title ?? x.name} valueLabel="Hours" empty="No watch time yet."
                        actions={(x) => <ActionMenu items={[{ label: 'Open player page', icon: <ExternalLink />, href: siteFor(x.name), external: true }]} />} />
                </Section>
                <Section title="Searches" hint="'No results' is what people want that the catalog doesn't have" actions={<Tabs tabs={[{ id: 'top', label: 'Top' }, { id: 'zero', label: 'No results' }]} value={searchTab} onChange={setSearchTab} />}>
                    <BarList rows={searchTab === 'top' ? r.content.searches : r.content.zeroSearches} valueLabel="Searches" extraLabel={searchTab === 'top' ? 'Results' : undefined} extraFmt={(v) => String(v)} empty={searchTab === 'top' ? 'No searches yet.' : 'Every search found something.'} csv={`searches-${searchTab}`}
                        actions={(x) => <ActionMenu items={[
                            { label: 'Search on TMDB', icon: <Search />, href: `https://www.themoviedb.org/search?query=${encodeURIComponent(x.name)}`, external: true },
                            { label: 'Try it on Riocut', icon: <ExternalLink />, href: `${SITES.movies}/search?q=${encodeURIComponent(x.name)}`, external: true },
                            { label: 'Copy', icon: <Copy />, onClick: () => copy(x.name) },
                        ]} />} />
                </Section>
                <Section title="What people play">
                    <BarList rows={r.content.split} valueLabel="Plays" label={(x) => <span className="capitalize">{x.name === 'tv' ? 'TV shows' : x.name === 'movie' ? 'Movies' : x.name === 'tv-channel' ? 'Live TV' : x.name}</span>} empty="No plays yet." />
                    {r.content.sports.length > 0 && (
                        <div className="mt-4 border-t border-line pt-3">
                            <p className="mb-1 px-2 text-xs font-medium text-fg-3">Top live streams</p>
                            <BarList rows={r.content.sports} valueLabel="Plays" limit={5} />
                        </div>
                    )}
                </Section>
            </div>
            <Section title="Movie servers" hint="Loads = a server finished loading. Switched away = viewers left it for another server. Reports are the player's own ok / bailed / timeout signals." padded={false}>
                {r.content.servers.length ? (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[720px]">
                            <thead className="border-b border-line"><tr>
                                <th className={th}>Server</th><th className={`${th} text-right`}>Loads</th><th className={`${th} text-right`}>Titles</th><th className={`${th} text-right`}>Switched away</th><th className={th}>Player success</th><th className="w-10" />
                            </tr></thead>
                            <tbody className="divide-y divide-line">
                                {r.content.servers.map((s) => {
                                    const away = s.loads ? s.away / s.loads : 0;
                                    const rep = s.ok + s.bailed + s.timeout;
                                    return (
                                        <tr key={s.slug} className="hover:bg-raised-hover">
                                            <td className={`${td} text-fg-2`}>
                                                <span className="flex items-center gap-2">{s.name}
                                                    {bySlug.get(s.slug)?.isDefault && <span className="rounded border border-line px-1 text-2xs text-fg-3">Default</span>}
                                                    {bySlug.get(s.slug) && !bySlug.get(s.slug)!.isEnabled && <span className="rounded border border-line px-1 text-2xs text-fg-4">Disabled</span>}
                                                </span>
                                            </td>
                                            <td className={`${td} text-right tabular-nums text-fg`}>{fmt(s.loads)}</td>
                                            <td className={`${td} text-right tabular-nums text-fg-3`}>{fmt(s.titles)}</td>
                                            <td className={`${td} text-right tabular-nums ${away > 0.4 ? 'text-red-400' : away > 0.2 ? 'text-amber-400' : 'text-fg-3'}`}>{fmt(s.away)} <span className="text-fg-4">· {pct(s.away, s.loads)}</span></td>
                                            <td className={td}>
                                                {rep ? (() => {
                                                    const ok = s.ok / rep;
                                                    return (
                                                        <span className="flex items-center gap-2 text-13 tabular-nums" title={`${s.ok} ok · ${s.bailed} bailed · ${s.timeout} timed out`}>
                                                            <span className={`h-1.5 w-1.5 rounded-full ${ok >= 0.85 ? 'bg-emerald-400' : ok >= 0.6 ? 'bg-amber-400' : 'bg-red-400'}`} />
                                                            <span className="text-fg">{pct(s.ok, rep)}</span>
                                                            <span className="text-xs text-fg-4">loaded · {fmt(s.bailed + s.timeout)} failed</span>
                                                        </span>
                                                    );
                                                })() : <span className="text-xs text-fg-4">—</span>}
                                            </td>
                                            <td className="pr-2">{test.isPending && bySlug.get(s.slug)?.id === test.variables ? <Spinner /> : <ActionMenu items={serverMenu(s.slug)} />}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : <p className="py-10 text-center text-13 text-fg-4">No server activity in this range yet.</p>}
            </Section>
        </>
    );
}

// ---------------------------------------------------------------- audience

function Audience({ r, pick }: { r: Report; pick: (k: string) => (n: string) => void }) {
    const [confirm, confirmNode] = useConfirm();
    const ban = useMutation({
        mutationFn: (u: { id: string; name: string }) => api(`/api/admin/users/${u.id}`, { method: 'PATCH', json: { isBanned: true } }),
        onSuccess: (_r, u) => toast.success(`${u.name} banned and signed out`), onError: (e: Error) => toast.error(e.message),
    });
    const [techTab, setTechTab] = useState<'browsers' | 'os' | 'screens'>('browsers');
    const product: [string, number, string?][] = [
        ['New accounts', r.product.newUsers, `${fmt(r.product.totalUsers)} total`],
        ['My List adds', r.product.watchlistAdds, `${fmt(r.product.watchlistTotal)} saved`],
        ['Continue watching', r.product.continueUpdates],
        ['Watch rooms', r.product.rooms],
        ['Room messages', r.product.chat],
        ['Match comments', r.product.matchComments],
        ['Blog comments', r.product.blogComments],
        ['Server reports', r.product.providerReports],
    ];
    return (
        <>
            {confirmNode}
            <div className="grid gap-4 lg:grid-cols-3">
                <Section title="Countries"><BarList rows={r.breakdown.countries} metric="visitors" onPick={pick('country')} label={(x) => <span>{flag(x.name)}&nbsp; {countryName(x.name)}</span>} csv="countries" /></Section>
                <Section title="Languages"><BarList rows={r.breakdown.languages} metric="visitors" onPick={pick('language')} label={(x) => `${languageName(x.name)}`} csv="languages" /></Section>
                <Section title="Technology" actions={<Tabs tabs={[{ id: 'browsers', label: 'Browser' }, { id: 'os', label: 'OS' }, { id: 'screens', label: 'Screen' }]} value={techTab} onChange={setTechTab} />}>
                    <BarList rows={r.breakdown[techTab]} metric="visitors" onPick={pick(techTab === 'browsers' ? 'browser' : techTab === 'os' ? 'os' : 'screen')} csv={techTab} />
                </Section>
            </div>
            <Section title="Most active members" padded={false} actions={<span className="text-xs text-fg-3"><span className="tabular-nums text-fg">{r.people.signedInSessionShare.toFixed(1)}%</span> of sessions signed in</span>}>
                {r.people.topUsers.length ? (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px]">
                            <thead className="border-b border-line"><tr><th className={th}>Member</th><th className={`${th} text-right`}>Views</th><th className={`${th} text-right`}>Plays</th><th className={`${th} text-right`}>Watched</th><th className={`${th} text-right`}>Last seen</th><th className="w-10" /></tr></thead>
                            <tbody className="divide-y divide-line">
                                {r.people.topUsers.map((u) => (
                                    <tr key={u.id} className="hover:bg-raised-hover">
                                        <td className={td}><a href={`/admin/users?u=${u.id}`} className="block"><span className="text-fg-2">{u.name || 'Unnamed'}</span> <span className="text-xs text-fg-4">{u.email}</span></a></td>
                                        <td className={`${td} text-right tabular-nums text-fg-3`}>{fmt(u.views)}</td>
                                        <td className={`${td} text-right tabular-nums text-fg-3`}>{fmt(u.plays)}</td>
                                        <td className={`${td} text-right tabular-nums text-fg`}>{u.watchHours.toFixed(1)} h</td>
                                        <td className={`${td} text-right text-xs text-fg-4`}>{new Date(u.lastSeen).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td>
                                        <td className="pr-2"><ActionMenu items={[
                                            { label: 'View profile', icon: <User />, href: `/admin/users?u=${u.id}` },
                                            { label: 'Their comments', icon: <MessageSquare />, href: `/admin/comments?search=${encodeURIComponent(u.email ?? '')}`, disabled: !u.email },
                                            { label: 'Copy email', icon: <Copy />, onClick: () => copy(u.email ?? ''), disabled: !u.email },
                                            'divider',
                                            { label: 'Ban', icon: <Ban />, danger: true, onClick: async () => { if (await confirm({ title: `Ban ${u.name || u.email}?`, body: 'They are signed out within a minute and can’t sign in again until unbanned.', action: 'Ban', danger: true })) ban.mutate({ id: u.id, name: u.name || u.email || 'User' }); } },
                                        ]} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <p className="py-10 text-center text-13 text-fg-4">No signed-in activity in this range.</p>}
            </Section>
            <Section title="Product activity" hint="Counted from the apps' own tables for this range" padded={false}>
                <dl className="grid grid-cols-2 sm:grid-cols-4">
                    {product.map(([label, v, sub]) => (
                        <div key={label} className="border-b border-r border-line px-4 py-3 [&:nth-child(4n)]:border-r-0">
                            <dt className="text-xs text-fg-3">{label}</dt>
                            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-fg">{fmt(v ?? 0)}</dd>
                            {sub && <dd className="text-2xs text-fg-4">{sub}</dd>}
                        </div>
                    ))}
                </dl>
            </Section>
        </>
    );
}

// ---------------------------------------------------------------- behaviour

function Behaviour({ r }: { r: Report }) {
    const top = r.funnel[0]?.count || 1;
    return (
        <>
            <div className="grid gap-4 lg:grid-cols-2">
                <Section title="Watch funnel" hint="Sessions reaching each step">
                    <ol className="space-y-3.5">
                        {r.funnel.map((f, i) => {
                            const prev = i ? r.funnel[i - 1].count : f.count;
                            return (
                                <li key={f.step}>
                                    <div className="mb-1.5 flex items-baseline justify-between text-13">
                                        <span className="text-fg-2"><span className="mr-2 text-xs tabular-nums text-fg-4">{i + 1}</span>{f.step}</span>
                                        <span className="tabular-nums text-fg">{fmt(f.count)} <span className="ml-1 text-xs text-fg-4">{pct(f.count, top)}</span></span>
                                    </div>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-fg-3" style={{ width: `${(f.count / top) * 100}%` }} /></div>
                                    {i > 0 && <p className="mt-1 text-2xs text-fg-4">{pct(f.count, prev)} of previous step</p>}
                                </li>
                            );
                        })}
                    </ol>
                </Section>
                <Section title="When people visit" hint={`Pageviews by weekday and hour (${TZ})`}><Heatmap cells={r.heatmap} /></Section>
            </div>
            <Section title="Returning visitors" hint="Of visitors first seen in a week, the share who came back in each following week" padded={false}><Retention rows={r.retention} /></Section>
            <Section title="Events" hint="Custom actions tracked in the apps">
                <BarList rows={r.events} label={(x) => <code className="text-xs text-fg-2">{x.name}</code>} empty="No events yet." csv="events" />
            </Section>
        </>
    );
}

function Heatmap({ cells }: { cells: { d: number; h: number; c: number }[] }) {
    if (!cells.length) return <p className="py-10 text-center text-13 text-fg-4">No pageviews yet.</p>;
    const grid = new Map(cells.map((x) => [`${x.d}-${x.h}`, x.c]));
    const max = Math.max(...cells.map((x) => x.c), 1);
    return (
        <div className="overflow-x-auto">
            <div className="min-w-[480px]">
                {DAYS.map((day, di) => (
                    <div key={day} className="flex items-center gap-[3px] py-[1.5px]">
                        <span className="w-9 text-2xs text-fg-4">{day}</span>
                        {Array.from({ length: 24 }, (_, h) => {
                            const c = grid.get(`${di + 1}-${h}`) ?? 0;
                            return <span key={h} title={`${day} ${h}:00 · ${c} views`} className="h-4 flex-1 rounded-[3px]" style={{ background: c ? `rgba(45,212,191,${0.12 + 0.78 * (c / max)})` : '#222225' }} />;
                        })}
                    </div>
                ))}
                <div className="ml-9 flex justify-between pt-1.5 text-2xs text-fg-4"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div>
            </div>
        </div>
    );
}

function Retention({ rows }: { rows: Report['retention'] }) {
    if (!rows.length) return <p className="py-10 text-center text-13 text-fg-4">Needs at least a week of visitors.</p>;
    const cols = Math.max(...rows.map((r) => r.weeks.length));
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
                <thead className="border-b border-line">
                    <tr>
                        <th className={th}>Week of</th><th className={`${th} text-right`}>Visitors</th>
                        {Array.from({ length: cols - 1 }, (_, i) => <th key={i} className={`${th} text-center`}>Week {i + 1}</th>)}
                    </tr>
                </thead>
                <tbody className="divide-y divide-line">
                    {rows.map((r) => (
                        <tr key={r.cohort}>
                            <td className={`${td} text-fg-2`}>{new Date(r.cohort + 'T00:00').toLocaleDateString([], { month: 'short', day: 'numeric' })}</td>
                            <td className={`${td} text-right tabular-nums text-fg`}>{fmt(r.size)}</td>
                            {Array.from({ length: cols - 1 }, (_, j) => {
                                const i = j + 1;
                                if (i >= r.weeks.length) return <td key={i} />;
                                const share = r.size ? r.weeks[i] / r.size : 0;
                                return (
                                    <td key={i} className="px-1 py-1">
                                        <div className="rounded py-1 text-center text-xs tabular-nums" style={{ background: `rgba(237,237,239,${0.03 + Math.min(share, 0.6) * 0.5})`, color: share > 0.3 ? '#ededef' : '#8b8b92' }} title={`${r.weeks[i]} of ${r.size} came back`}>
                                            {share ? `${Math.round(share * 100)}%` : '—'}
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

// ---------------------------------------------------------------- speed

// Google's thresholds: [good up to, poor above]. Values in ms except CLS (unitless).
const VITALS: { id: string; label: string; what: string; good: number; poor: number }[] = [
    { id: 'LCP', label: 'Largest Contentful Paint', what: 'Main content visible', good: 2500, poor: 4000 },
    { id: 'INP', label: 'Interaction to Next Paint', what: 'Click to screen update', good: 200, poor: 500 },
    { id: 'CLS', label: 'Cumulative Layout Shift', what: 'Content jumping around', good: 0.1, poor: 0.25 },
    { id: 'FCP', label: 'First Contentful Paint', what: 'Anything on screen', good: 1800, poor: 3000 },
    { id: 'TTFB', label: 'Time to First Byte', what: 'Server response', good: 800, poor: 1800 },
];
const vitalText = (id: string, v: number) => (id === 'CLS' ? v.toFixed(2) : v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`);
const rating = (v: number, t: { good: number; poor: number }) => (v <= t.good ? ['bg-emerald-400', 'Good'] : v <= t.poor ? ['bg-amber-400', 'Needs work'] : ['bg-red-400', 'Poor']);

function Speed({ data, app }: { data: Report['speed']; app: string }) {
    if (!data.metrics.length) return <Panel><p className="py-10 text-center text-13 text-fg-4">No speed samples yet. They arrive as visitors browse (1 in 4 sessions).</p></Panel>;
    const by = new Map(data.metrics.map((m) => [m.metric, m]));
    return (
        <>
            <Section title="Core Web Vitals" hint="p75 = 75% of visits were at least this fast. Google ranks sites by it." padded={false}
                actions={<button onClick={() => downloadCsv('web-vitals', ['metric', 'p75', 'samples', 'good', 'poor'], data.metrics.map((m) => [m.metric, m.p75, m.samples, m.good, m.poor]))} className="text-fg-4 hover:text-fg-2" title="Download CSV"><Download className="h-3.5 w-3.5" /></button>}>
                <table className="w-full">
                    <thead className="border-b border-line"><tr><th className={th}>Metric</th><th className={`${th} text-right`}>p75</th><th className={th}>Rating</th><th className={th}>Visits</th><th className={`${th} text-right`}>Samples</th></tr></thead>
                    <tbody className="divide-y divide-line">
                        {VITALS.map((t) => {
                            const m = by.get(t.id);
                            const good = m?.samples ? (m.good / m.samples) * 100 : 0, poor = m?.samples ? (m.poor / m.samples) * 100 : 0;
                            const [dot, word] = m ? rating(m.p75, t) : ['bg-fg-4', 'No data'];
                            return (
                                <tr key={t.id}>
                                    <td className={td}><p className="text-fg-2">{t.label} <span className="text-xs text-fg-4">{t.id}</span></p><p className="text-xs text-fg-4">{t.what}</p></td>
                                    <td className={`${td} text-right text-base font-medium tabular-nums text-fg`}>{m ? vitalText(t.id, m.p75) : '—'}</td>
                                    <td className={td}><span className="flex items-center gap-1.5 text-xs text-fg-3"><span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{word}</span></td>
                                    <td className={`${td} tabular-nums text-fg-3`}>{m ? <>{good.toFixed(0)}% <span className="text-fg-4">good</span> · {poor.toFixed(0)}% <span className="text-fg-4">poor</span></> : '—'}</td>
                                    <td className={`${td} text-right tabular-nums text-fg-3`}>{fmt(m?.samples ?? 0)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </Section>
            {data.pages.length > 0 && (
                <Section title="Slowest pages" hint="By Largest Contentful Paint, p75, pages with 5+ samples" padded={false}>
                    <ul className="divide-y divide-line">
                        {data.pages.map((p) => {
                            const [dot] = rating(p.p75, VITALS[0]);
                            return (
                                <li key={p.page} className="flex items-center justify-between gap-3 px-4 py-2 text-13">
                                    <a href={siteFor(p.page, app)} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center gap-1.5 hover:underline"><code className="truncate text-xs text-fg-2">{p.page}</code><ExternalLink className="h-3 w-3 shrink-0 text-fg-4" /></a>
                                    <span className="flex shrink-0 items-center gap-3 tabular-nums"><span className="text-xs text-fg-4">{fmt(p.samples)} samples</span><span className="flex items-center gap-1.5 text-fg"><span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{vitalText('LCP', p.p75)}</span></span>
                                </li>
                            );
                        })}
                    </ul>
                </Section>
            )}
        </>
    );
}
