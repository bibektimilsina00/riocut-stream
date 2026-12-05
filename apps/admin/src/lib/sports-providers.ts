export const SPORTS_KINDS = {
    sportsrc: { label: 'SportSRC', needsUrl: false },
    ppv: { label: 'PPV', needsUrl: false },
    streamed: { label: 'Streamed (mirror)', needsUrl: true },
    esportex: { label: 'eSportex', needsUrl: false },
    yono: { label: 'Yono TV (cricket)', needsUrl: false },
    channels: { label: 'Cricket channels', needsUrl: false },
} as const;
export type SportsKind = keyof typeof SPORTS_KINDS;

/** Validate a create/edit body; returns Prisma data or an error. */
export function parseSportsProvider(b: Record<string, unknown>, partial = false) {
    const d: { kind?: string; name?: string; baseUrl?: string | null; isEnabled?: boolean } = {};
    if (b.kind !== undefined || !partial) {
        if (!(String(b.kind) in SPORTS_KINDS)) return { error: `Type must be one of: ${Object.keys(SPORTS_KINDS).join(', ')}` };
        d.kind = String(b.kind);
    }
    if (b.name !== undefined || !partial) {
        const name = String(b.name ?? '').trim().slice(0, 60);
        if (!name) return { error: 'Name is required' };
        d.name = name;
    }
    if (b.baseUrl !== undefined) {
        const url = String(b.baseUrl ?? '').trim().replace(/\/+$/, '');
        if (url && !/^https:\/\/[^\s]+$/.test(url)) return { error: 'Base URL must start with https://' };
        d.baseUrl = url || null;
    }
    if (d.kind && SPORTS_KINDS[d.kind as SportsKind].needsUrl && !d.baseUrl && !partial) return { error: 'Streamed mirrors need a base URL' };
    if (b.isEnabled !== undefined) d.isEnabled = !!b.isEnabled;
    return { data: d };
}
