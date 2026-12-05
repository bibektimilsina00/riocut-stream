'use client';

import { useState, type ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Download, Info } from 'lucide-react';

// ---------------------------------------------------------------- formatting

export const fmt = (n: number) =>
    n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 10_000 ? `${(n / 1000).toFixed(1)}k` : Math.round(n).toLocaleString();

export function fmtDur(sec: number) {
    if (!sec || sec < 1) return '0s';
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60);
    return h ? `${h}h ${m}m` : m ? `${m}m ${s}s` : `${s}s`;
}

const regionNames = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
const languageNames = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(['en'], { type: 'language' }) : null;

export const flag = (cc: string) =>
    /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌐';
export const countryName = (cc: string) => {
    try {
        return /^[A-Z]{2}$/.test(cc) ? regionNames?.of(cc) ?? cc : cc;
    } catch {
        return cc;
    }
};
export const languageName = (code: string) => {
    try {
        return languageNames?.of(code) ?? code;
    } catch {
        return code;
    }
};

/** % change; null when there is nothing to compare against. */
export const delta = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : cur > 0 ? null : 0);

export function downloadCsv(name: string, header: string[], rows: (string | number)[][]) {
    const esc = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const blob = new Blob([[header, ...rows].map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${name}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
}

// ---------------------------------------------------------------- building blocks

export function Card({ title, hint, action, children, className = '' }: { title?: ReactNode; hint?: string; action?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={`rounded-xl border border-line bg-raised/50 p-4 ${className}`}>
            {(title || action) && (
                <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 className="flex items-center gap-2 text-13 font-medium text-fg">
                        {title}
                        {hint && (
                            <span title={hint} className="text-gray-500 hover:text-gray-300">
                                <Info className="h-3.5 w-3.5" />
                            </span>
                        )}
                    </h2>
                    {action}
                </div>
            )}
            {children}
        </section>
    );
}

export function Kpi({ label, value, cur, prev, invert = false, hint }: { label: string; value: string; cur: number; prev: number; invert?: boolean; hint?: string }) {
    const d = delta(cur, prev);
    const good = d === null ? true : invert ? d <= 0 : d >= 0;
    return (
        <div className="rounded-xl border border-line bg-raised/50 px-4 py-3" title={hint}>
            <p className="text-xs text-fg-3">{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-fg">{value}</p>
            <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${d === null || d === 0 ? 'text-fg-4' : good ? 'text-emerald-400' : 'text-red-400'}`}>
                {d === null || d === 0 ? '—' : (
                    <>
                        {d > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                        {Math.abs(d).toFixed(d > -10 && d < 10 ? 1 : 0)}%
                    </>
                )}
                <span className="font-normal text-fg-4">vs previous</span>
            </p>
        </div>
    );
}

export function Delta({ cur, prev, invert }: { cur: number; prev: number; invert?: boolean }) {
    const d = delta(cur, prev);
    if (d === null || d === 0 || !isFinite(d)) return <span className="text-xs text-fg-4">—</span>;
    const good = invert ? d < 0 : d > 0;
    return (
        <span className={`inline-flex items-center gap-0.5 text-xs tabular-nums ${good ? 'text-emerald-400' : 'text-red-400'}`}>
            {d > 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}{Math.abs(d).toFixed(Math.abs(d) < 10 ? 1 : 0)}%
        </span>
    );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
    return (
        <div className="flex flex-wrap gap-1 rounded-md border border-line bg-canvas p-0.5">
            {tabs.map((t) => (
                <button
                    key={t.id}
                    onClick={() => onChange(t.id)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition ${value === t.id ? 'bg-raised-hover text-fg' : 'text-fg-3 hover:text-fg'}`}
                >
                    {t.label}
                </button>
            ))}
        </div>
    );
}

export type BarRow = { name: string; visitors: number; views: number; extra?: number };

/** Ranked list with faint proportional bars. Clicking a row (when `onPick` is given) filters the dashboard by it. */
export function BarList({
    rows, label = (r) => r.name, metric = 'views', extraLabel, extraFmt = (v) => String(v), onPick, empty = 'No data in this range yet.', csv, limit = 8, valueLabel = 'Views', hideVisitors, actions,
}: {
    rows: BarRow[];
    label?: (r: BarRow) => ReactNode;
    metric?: 'views' | 'visitors';
    extraLabel?: string;
    extraFmt?: (v: number) => string;
    onPick?: (name: string) => void;
    empty?: string;
    csv?: string;
    limit?: number;
    valueLabel?: string;
    hideVisitors?: boolean;
    /** Per-row actions, shown on hover at the end of the row. */
    actions?: (r: BarRow) => ReactNode;
}) {
    const [all, setAll] = useState(false);
    if (!rows.length) return <p className="py-10 text-center text-13 text-fg-4">{empty}</p>;
    const max = Math.max(...rows.map((r) => r[metric]), 1);
    const shown = all ? rows : rows.slice(0, limit);
    return (
        <div>
            <div className="flex justify-between px-2 pb-1.5 text-2xs font-medium uppercase tracking-wide text-fg-4">
                <span />
                <span className="flex gap-4">
                    {extraLabel && <span className="w-16 text-right">{extraLabel}</span>}
                    {!hideVisitors && <span className="w-14 text-right">Visitors</span>}
                    <span className="w-14 text-right">{valueLabel}</span>
                    {actions && <span className="w-7" />}
                </span>
            </div>
            <ul>
                {shown.map((r) => (
                    <li key={r.name} className="group/row flex items-center gap-1">
                        <button
                            disabled={!onPick}
                            onClick={() => onPick?.(r.name)}
                            title={onPick ? 'Filter by this' : undefined}
                            className="group relative flex h-8 min-w-0 flex-1 items-center justify-between gap-3 overflow-hidden rounded-md px-2 text-left text-13 enabled:hover:bg-raised-hover"
                        >
                            <span className="absolute inset-y-1 left-0 rounded bg-white/[0.045]" style={{ width: `${(r[metric] / max) * 100}%` }} />
                            <span className="relative min-w-0 truncate text-fg-2 group-enabled:group-hover:text-fg">{label(r)}</span>
                            <span className="relative flex shrink-0 gap-4 tabular-nums">
                                {extraLabel && <span className="w-16 text-right text-fg-4">{r.extra === undefined ? '—' : extraFmt(r.extra)}</span>}
                                {!hideVisitors && <span className="w-14 text-right text-fg-3">{fmt(r.visitors)}</span>}
                                <span className="w-14 text-right text-fg">{fmt(r.views)}</span>
                            </span>
                        </button>
                        {actions && <span className="flex w-7 shrink-0 justify-center opacity-0 transition focus-within:opacity-100 group-hover/row:opacity-100">{actions(r)}</span>}
                    </li>
                ))}
            </ul>
            {(rows.length > limit || csv) && (
                <div className="mt-2 flex items-center justify-between px-2">
                    {rows.length > limit ? (
                        <button onClick={() => setAll((a) => !a)} className="text-xs text-fg-3 hover:text-fg">{all ? 'Show less' : `Show all ${rows.length}`}</button>
                    ) : <span />}
                    {csv && (
                        <button
                            onClick={() => downloadCsv(csv, ['name', 'visitors', 'views', ...(extraLabel ? [extraLabel] : [])], rows.map((r) => [r.name, r.visitors, r.views, ...(extraLabel ? [r.extra ?? ''] : [])]))}
                            className="flex items-center gap-1 text-xs text-fg-4 hover:text-fg-2"
                        ><Download className="h-3 w-3" /> CSV</button>
                    )}
                </div>
            )}
        </div>
    );
}

export function Empty({ children }: { children: ReactNode }) {
    return <p className="py-10 text-center text-13 text-fg-4">{children}</p>;
}
