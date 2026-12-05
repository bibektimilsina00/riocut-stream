import type { Prisma } from '@prisma/client';
import { prisma } from '@riocut/db';
import { getActiveTmdbKey } from '@riocut/services';
import { sanitizePostHtml } from '@riocut/services/html';

export const CATEGORIES = ['review', 'news', 'guide', 'analysis'] as const;
export const ROBOTS = ['index,follow', 'noindex,follow', 'index,nofollow', 'noindex,nofollow'] as const;

export const slugify = (s: string) =>
    s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
export const readingTime = (html: string) => Math.max(1, Math.round(text(html).split(' ').filter(Boolean).length / 220));
export const excerptFrom = (html: string) => { const t = text(html); return t.length > 200 ? `${t.slice(0, t.lastIndexOf(' ', 197))}…` : t; };

export async function uniqueSlug(base: string, excludeId?: string) {
    const root = slugify(base) || 'post';
    for (let i = 0; i < 50; i++) {
        const slug = i ? `${root}-${i + 1}` : root;
        const hit = await prisma.blogPost.findFirst({ where: { slug, ...(excludeId && { id: { not: excludeId } }) }, select: { id: true } });
        if (!hit) return slug;
    }
    return `${root}-${Date.now().toString(36)}`;
}

/** Fill the linked movie/show fields from TMDB, so the editor only sends { mediaType, mediaId }. */
export async function mediaFields(mediaType: string, mediaId: number) {
    const key = await getActiveTmdbKey();
    if (!key) throw new Error('No TMDB key configured (Settings → Integrations)');
    const r = await fetch(`https://api.themoviedb.org/3/${mediaType}/${mediaId}?api_key=${key}&append_to_response=credits`, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
    if (r.status === 404) throw new Error('That title doesn’t exist on TMDB');
    if (!r.ok) throw new Error('Couldn’t reach TMDB');
    const d = await r.json();
    return {
        mediaId, mediaType,
        mediaTitle: d.title ?? d.name ?? null,
        mediaPosterPath: d.poster_path ?? null,
        mediaBackdropPath: d.backdrop_path ?? null,
        mediaReleaseDate: d.release_date ?? d.first_air_date ?? null,
        mediaGenres: (d.genres ?? []).map((g: { name: string }) => g.name),
        mediaRating: typeof d.vote_average === 'number' ? d.vote_average : null,
        mediaOverview: d.overview ?? null,
        mediaCast: (d.credits?.cast ?? []).slice(0, 10).map((c: { id: number; name: string; character: string; profile_path: string | null }) => ({ id: c.id, name: c.name, character: c.character, profile_path: c.profile_path })),
    };
}

const CLEAR_MEDIA = { mediaId: null, mediaType: null, mediaTitle: null, mediaPosterPath: null, mediaBackdropPath: null, mediaReleaseDate: null, mediaGenres: [], mediaRating: null, mediaOverview: null, mediaCast: undefined };

const str = (v: unknown, max: number) => (v === undefined ? undefined : String(v ?? '').trim().slice(0, max));
const opt = (v: unknown, max: number) => { const s = str(v, max); return s === undefined ? undefined : s || null; };
const list = (v: unknown) => (v === undefined ? undefined : (Array.isArray(v) ? v : String(v).split(',')).map((x) => String(x).trim().toLowerCase()).filter(Boolean).slice(0, 20));
const url = (v: unknown) => { const s = opt(v, 500); if (s && !/^https:\/\//.test(s)) throw new Error('Image and canonical URLs must start with https://'); return s; };

/**
 * Turn the editor's JSON into Prisma data. Only these fields can be written; anything else in the
 * body (viewCount, authorId, id…) is ignored. Throws an Error with a message for the editor.
 */
export async function postData(b: Record<string, unknown>, existing?: { id: string; status: string; publishedAt: Date | null; mediaId: number | null; mediaType: string | null }) {
    const d: Prisma.BlogPostUncheckedUpdateInput = {};
    const title = str(b.title, 160);
    if (title !== undefined) { if (!title) throw new Error('Title is required'); d.title = title; }
    if (b.content !== undefined) { d.content = sanitizePostHtml(String(b.content)); d.readingTime = readingTime(d.content as string); }
    const excerpt = str(b.excerpt, 300);
    if (excerpt !== undefined) d.excerpt = excerpt || (typeof d.content === 'string' ? excerptFrom(d.content) : '');
    if (b.category !== undefined) { if (!(CATEGORIES as readonly string[]).includes(String(b.category))) throw new Error('Unknown category'); d.category = String(b.category); }
    if (b.tags !== undefined) d.tags = list(b.tags);
    if (b.keywords !== undefined) d.keywords = list(b.keywords);
    if (b.featuredImage !== undefined) d.featuredImage = url(b.featuredImage);
    if (b.ogImage !== undefined) d.ogImage = url(b.ogImage);
    if (b.canonicalUrl !== undefined) d.canonicalUrl = url(b.canonicalUrl);
    if (b.metaTitle !== undefined) d.metaTitle = opt(b.metaTitle, 70);
    if (b.metaDescription !== undefined) d.metaDescription = opt(b.metaDescription, 170);
    if (b.robotsMeta !== undefined) { if (!(ROBOTS as readonly string[]).includes(String(b.robotsMeta))) throw new Error('Unknown robots value'); d.robotsMeta = String(b.robotsMeta); }
    if (b.slug !== undefined || (!existing && title)) d.slug = await uniqueSlug(String(b.slug || title), existing?.id);

    if (b.mediaId !== undefined) {
        if (!b.mediaId) Object.assign(d, CLEAR_MEDIA);
        else {
            const id = Number(b.mediaId); const type = String(b.mediaType);
            if (!Number.isInteger(id) || !['movie', 'tv'].includes(type)) throw new Error('Invalid linked title');
            if (id !== existing?.mediaId || type !== existing?.mediaType) Object.assign(d, await mediaFields(type, id));
        }
    }

    if (b.status !== undefined) {
        if (!['draft', 'published'].includes(String(b.status))) throw new Error('Unknown status');
        d.status = String(b.status);
        // Keep the original publish date when re-publishing or saving; allow an explicit date.
        if (d.status === 'published') d.publishedAt = b.publishedAt ? new Date(String(b.publishedAt)) : existing?.publishedAt ?? new Date();
    } else if (b.publishedAt && existing?.status === 'published') d.publishedAt = new Date(String(b.publishedAt));
    if (d.publishedAt instanceof Date && isNaN(+d.publishedAt)) throw new Error('Invalid publish date');
    return d;
}
