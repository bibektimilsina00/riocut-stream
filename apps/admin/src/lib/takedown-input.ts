/** Validates a takedown request. Accepts a TMDB id, or a match key / sports-site match link. */
export const TAKEDOWN_REASONS = { copyright: 'Copyright notice', legal: 'Other legal request', quality: 'Broken or wrong content', other: 'Other' } as const;

export function parseTakedown(b: Record<string, unknown>): { error?: string; data?: { kind: string; ref: string; title: string; reason: string; note: string | null } } {
    const kind = String(b.kind ?? '');
    if (!['movie', 'tv', 'match'].includes(kind)) return { error: 'Choose movie, show or match' };
    let ref = String(b.ref ?? '').trim();
    if (kind === 'match') {
        const m = ref.match(/\/match\/([^/?#]+)\/([^/?#]+)/); // a pasted sports link
        if (m) ref = `${decodeURIComponent(m[1])}:${decodeURIComponent(m[2])}`;
        if (!/^[\w-]+:[^\s/]+$/.test(ref)) return { error: 'Paste the match link from the sports site' };
    } else if (!/^\d{1,9}$/.test(ref)) return { error: 'Pick a title' };
    const title = String(b.title ?? '').trim().slice(0, 200) || ref;
    const reason = String(b.reason ?? '');
    if (!(reason in TAKEDOWN_REASONS)) return { error: 'Choose a reason' };
    const note = String(b.note ?? '').trim().slice(0, 1000) || null;
    return { data: { kind, ref, title, reason, note } };
}
