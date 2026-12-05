import { NextResponse } from 'next/server';
import { prisma } from '@riocut/db';
import { getActiveTmdbKeyStatus } from '@riocut/services';
import { requireAdminAuth } from '@/lib/admin-auth';
import { lastCleanup } from '@/lib/cleanup';

const DEV = process.env.NODE_ENV !== 'production';
const SITES = [
    { name: 'Movies', url: DEV ? 'http://localhost:8000' : 'https://riocut.com' },
    { name: 'Sports', url: DEV ? 'http://localhost:5556' : 'https://sports.riocut.com' },
    { name: 'TV', url: DEV ? 'http://localhost:3333' : 'https://tv.riocut.com' },
    { name: 'Blog', url: DEV ? 'http://localhost:4444' : 'https://blog.riocut.com' },
];
const TABLES = ['AnalyticsEvent', 'User', 'VideoProviderReport', 'SportsSourceReport', 'TitleLanguageReport', 'ChatMessage', 'MatchComment', 'WatchRoom', 'Notification', 'AdminAuditLog'];

async function ping(url: string) {
    const t = Date.now();
    try {
        const r = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(5000), cache: 'no-store' });
        return { ok: r.ok, status: r.status, ms: Date.now() - t };
    } catch (e) {
        return { ok: false, status: 0, ms: Date.now() - t, error: (e as Error).name === 'TimeoutError' ? 'Timed out' : 'Unreachable' };
    }
}

/** Live checks: database, each site's /api/health, table sizes, TMDB key, last cleanup. */
export async function GET() {
    const { error } = await requireAdminAuth();
    if (error) return error;

    const t = Date.now();
    const db = await prisma.$queryRaw`SELECT 1`.then(() => ({ ok: true, ms: Date.now() - t })).catch(() => ({ ok: false, ms: Date.now() - t }));

    const [sites, sizes, dbSize, tmdb, cleanup] = await Promise.all([
        Promise.all(SITES.map(async (s) => ({ ...s, ...(await ping(s.url)) }))),
        prisma.$queryRawUnsafe<{ table: string; rows: bigint; bytes: bigint }[]>(
            `SELECT c.relname AS table, GREATEST(c.reltuples, 0)::bigint AS rows, pg_total_relation_size(c.oid)::bigint AS bytes
             FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = current_schema() AND c.relkind = 'r' AND c.relname = ANY($1)`, TABLES,
        ).catch(() => []),
        prisma.$queryRaw<{ size: bigint }[]>`SELECT pg_database_size(current_database())::bigint AS size`.then((r) => Number(r[0]?.size ?? 0)).catch(() => 0),
        getActiveTmdbKeyStatus().catch(() => null),
        lastCleanup(),
    ]);

    return NextResponse.json({
        db, dbSize,
        tables: sizes.map((s) => ({ table: s.table, rows: Number(s.rows), bytes: Number(s.bytes) })).sort((a, b) => b.bytes - a.bytes),
        sites, tmdb, cleanup,
        runtime: {
            node: process.version, env: process.env.NODE_ENV ?? 'production', uptimeSec: Math.round(process.uptime()),
            memoryMb: Math.round(process.memoryUsage().rss / 1048576), version: process.env.APP_VERSION ?? null,
        },
    });
}
