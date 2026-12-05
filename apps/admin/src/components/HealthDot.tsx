import { timeAgo } from '@/components/ui';

const DOT: Record<string, string> = { healthy: 'bg-emerald-400', degraded: 'bg-amber-400', offline: 'bg-red-400' };
const TEXT: Record<string, string> = { healthy: 'Healthy', degraded: 'Slow', offline: 'Offline' };

/** Last check (manual or automatic): coloured dot + words; uptime over 24h underneath when known. */
export function HealthDot({ status, ms, checked, uptime }: { status: string | null; ms: number | null; checked: string | null; uptime?: number | null }) {
    if (!checked) return <span className="text-xs text-fg-4">Not checked yet</span>;
    return (
        <span className="block text-xs" title={`Checked ${timeAgo(checked)}`}>
            <span className="flex items-center gap-1.5 whitespace-nowrap text-fg-3">
                <span className={`h-1.5 w-1.5 rounded-full ${DOT[status ?? ''] ?? 'bg-fg-4'}`} />
                {TEXT[status ?? ''] ?? 'Unknown'}{ms != null && <span className="text-fg-4">· {ms} ms</span>}
            </span>
            {uptime != null && <span className={`mt-0.5 block pl-3 tabular-nums ${uptime < 95 ? 'text-amber-400' : 'text-fg-4'}`}>{uptime}% up · 24h</span>}
        </span>
    );
}
