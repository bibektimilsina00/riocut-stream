import { prisma } from '@riocut/db';

/**
 * Human names for sports match keys ("football:12345" → "Arsenal vs Chelsea"), taken from the
 * page titles our own analytics recorded on /match/<category>/<id>. Unknown keys fall back to
 * the key itself.
 */
export async function matchTitles(keys: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(keys)].filter((k) => k.includes(':'));
    if (!unique.length) return new Map();
    const paths = unique.map((k) => `/match/${k.replace(':', '/')}`);
    const rows = await prisma.analyticsEvent.findMany({
        where: { app: 'sports', type: 'pageview', path: { in: paths }, title: { not: null } },
        distinct: ['path'], orderBy: { createdAt: 'desc' }, select: { path: true, title: true },
    });
    const clean = (t: string) => t.replace(/\s*[|·–-]\s*Riocut.*$/i, '').replace(/^Watch\s+/i, '').replace(/\s+(Live Stream|Live)$/i, '').trim();
    return new Map(rows.map((r) => [r.path.replace('/match/', '').replace('/', ':'), clean(r.title!)]));
}
