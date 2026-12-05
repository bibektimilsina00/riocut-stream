/** Validate a movie-server create/edit body. Templates use {tmdbId}, {season}, {episode}. */
export function parseVideoProvider(b: Record<string, unknown>, partial = false) {
    const d: Record<string, unknown> = {};
    const str = (k: string, max = 300) => String(b[k] ?? '').trim().slice(0, max);
    const has = (k: string) => b[k] !== undefined;

    if (has('name') || !partial) { const v = str('name', 60); if (!v) return { error: 'Name is required' }; d.name = v; }
    if (has('slug') || has('name') && !partial) {
        const v = (str('slug', 60) || String(d.name ?? '')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (!v) return { error: 'Slug is required' };
        d.slug = v;
    }
    for (const k of ['movieTemplate', 'tvTemplate'] as const) {
        if (!has(k) && partial) continue;
        const v = str(k, 500);
        if (!/^https:\/\/[^\s]+$/.test(v)) return { error: `${k === 'movieTemplate' ? 'Movie' : 'TV'} URL must start with https://` };
        if (!v.includes('{tmdbId}')) return { error: `${k === 'movieTemplate' ? 'Movie' : 'TV'} URL must contain {tmdbId}` };
        if (k === 'tvTemplate' && !(v.includes('{season}') && v.includes('{episode}'))) return { error: 'TV URL must contain {season} and {episode}' };
        d[k] = v;
    }
    if (d.movieTemplate) d.baseUrl = new URL(String(d.movieTemplate).replace(/\{[^}]+\}/g, 'x')).origin;
    if (has('quality') || !partial) d.quality = str('quality', 20) || 'HD';
    if (has('languages')) d.languages = (Array.isArray(b.languages) ? b.languages : String(b.languages).split(',')).map((x) => String(x).trim().toLowerCase()).filter((x) => /^[a-z]{2}$/.test(x));
    if (has('subtitleParam')) d.subtitleParam = str('subtitleParam', 40) || null;
    if (has('description')) d.description = str('description', 300) || null;
    for (const k of ['isEnabled', 'hasSubtitles', 'hasMultiQuality', 'hasAutoplay', 'isDefault'] as const) if (has(k)) d[k] = !!b[k];
    return { data: d };
}
