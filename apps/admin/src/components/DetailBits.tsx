'use client';

import type { ReactNode } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';

/** Small shared pieces for the title and match pages. */
export function DailyChart({ data, metric = 'plays' }: { data: { t: string; plays: number; viewers: number }[]; metric?: 'plays' | 'viewers' }) {
    return (
        <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                    <XAxis dataKey="t" tickFormatter={(t) => new Date(t + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} tick={{ fill: '#6b6b72', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={32} />
                    <Tooltip cursor={{ stroke: '#323237' }} contentStyle={{ background: '#1a1a1c', border: '1px solid #323237', borderRadius: 8, fontSize: 12 }} labelStyle={{ color: '#9a9aa0' }}
                        labelFormatter={(t) => new Date(t + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} />
                    <Area type="monotone" dataKey={metric} name={metric === 'plays' ? 'Plays' : 'Viewers'} stroke="#2dd4bf" strokeWidth={1.5} fill="transparent" />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}

export function Meter({ label, value, max, right }: { label: ReactNode; value: number; max: number; right: ReactNode }) {
    return (
        <li className="relative flex items-center gap-3 px-1 py-1.5 text-13">
            <span className="absolute inset-y-0.5 left-0 rounded bg-white/[0.045]" style={{ width: `${max ? Math.max(2, (value / max) * 100) : 0}%` }} />
            <span className="relative min-w-0 flex-1 truncate pl-2 text-fg-2">{label}</span>
            <span className="relative pr-2 tabular-nums text-fg-3">{right}</span>
        </li>
    );
}

export function Muted({ children }: { children: ReactNode }) {
    return <p className="py-6 text-center text-13 text-fg-4">{children}</p>;
}
