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
        <section className={`rounded-2xl border border-gray-800 bg-gray-900/70 p-5 ${className}`}>
            {(title || action) && (
                <div className="mb-4 flex items-center justify-between gap-3">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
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
        <div className="rounded-2xl border border-gray-800 bg-gray-900/70 p-4" title={hint}>
            <p className="text-xs font-medium text-gray-400">{label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-white">{value}</p>
            <p className={`mt-1 flex items-center gap-1 text-xs font-medium ${d === 0 ? 'text-gray-500' : good ? 'text-emerald-400' : 'text-rose-400'}`}>
                {d === null ? 'new' : d === 0 ? '—' : (
                    <>
                        {d > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                        {Math.abs(d).toFixed(d > -10 && d < 10 ? 1 : 0)}%
                    </>
                )}
                <span className="font-normal text-gray-500">vs previous</span>
            </p>
        </div>
    );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
    return (
        <div className="flex flex-wrap gap-1 rounded-lg bg-gray-800/60 p-0.5">
            {tabs.map((t) => (
                <button
                    key={t.id}
                    onClick={() => onChange(t.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${value === t.id ? 'bg-gray-700 text-white shadow' : 'text-gray-400 hover:text-white'}`}
                >
                    {t.label}
                </button>
            ))}
        </div>
    );
}

export type BarRow = { name: string; visitors: number; views: number; extra?: number };

/**
 * Ranked list with proportional bars. Clicking a row (when `onPick` is given) filters the whole
 * dashboard by it.
 */
export function BarList({
    rows, label = (r) => r.name, metric = 'views', extraLabel, extraFmt = (v) => String(v), onPick, empty = 'No data in this range yet.', csv,
}: {
    rows: BarRow[];
    label?: (r: BarRow) => ReactNode;
    metric?: 'views' | 'visitors';
    extraLabel?: string;
    extraFmt?: (v: number) => string;
    onPick?: (name: string) => void;
    empty?: string;
    csv?: string;
}) {
    const [all, setAll] = useState(false);
    if (!rows.length) return <p className="py-8 text-center text-sm text-gray-500">{empty}</p>;
    const max = Math.max(...rows.map((r) => r[metric]), 1);
    const shown = all ? rows : rows.slice(0, 8);
    return (
        <div>
            <div className="mb-2 flex justify-between px-1 text-[11px] font-medium uppercase tracking-wider text-gray-500">
                <span>Name</span>
                <span className="flex gap-6">
                    {extraLabel && <span>{extraLabel}</span>}
                    <span className="w-14 text-right">Visitors</span>
                    <span className="w-14 text-right">Views</span>
                </span>
            </div>
            <ul className="space-y-1">
                {shown.map((r) => (
                    <li key={r.name}>
                        <button
                            disabled={!onPick}
                            onClick={() => onPick?.(r.name)}
                            title={onPick ? 'Filter by this' : undefined}
                            className="group relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-lg px-2 py-1.5 text-left text-sm enabled:hover:bg-gray-800/60"
                        >
                            <span className="absolute inset-y-0 left-0 rounded-lg bg-teal-500/15 transition-all" style={{ width: `${(r[metric] / max) * 100}%` }} />
                            <span className="relative min-w-0 truncate text-gray-200 group-enabled:group-hover:text-white">{label(r)}</span>
                            <span className="relative flex shrink-0 gap-6 tabular-nums">
                                {extraLabel && <span className="text-gray-400">{r.extra === undefined ? '—' : extraFmt(r.extra)}</span>}
                                <span className="w-14 text-right text-gray-400">{fmt(r.visitors)}</span>
                                <span className="w-14 text-right font-medium text-white">{fmt(r.views)}</span>
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
            <div className="mt-2 flex items-center justify-between">
                {rows.length > 8 ? (
                    <button onClick={() => setAll((a) => !a)} className="text-xs font-medium text-teal-400 hover:text-teal-300">
                        {all ? 'Show less' : `Show all ${rows.length}`}
                    </button>
                ) : <span />}
                {csv && (
                    <button
                        onClick={() => downloadCsv(csv, ['name', 'visitors', 'views', ...(extraLabel ? [extraLabel] : [])], rows.map((r) => [r.name, r.visitors, r.views, ...(extraLabel ? [r.extra ?? ''] : [])]))}
                        className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-300"
                    >
                        <Download className="h-3 w-3" /> CSV
                    </button>
                )}
            </div>
        </div>
    );
}

export function Empty({ children }: { children: ReactNode }) {
    return <p className="py-8 text-center text-sm text-gray-500">{children}</p>;
}
