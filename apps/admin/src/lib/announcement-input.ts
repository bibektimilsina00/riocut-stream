import { ANNOUNCEMENT_APPS } from '@riocut/services/announcements';

export const ANNOUNCEMENT_TYPES = ['info', 'warning', 'error', 'maintenance'] as const;

/** Validate the announcement form; returns Prisma data or an error message. */
export function parseAnnouncement(b: Record<string, unknown>) {
    const title = String(b.title ?? '').trim();
    const message = String(b.message ?? '').trim();
    const type = String(b.type ?? 'info');
    const link = String(b.link ?? '').trim() || null;
    const apps = Array.isArray(b.apps) ? b.apps.map(String) : [];
    const date = (v: unknown) => (v ? new Date(String(v)) : null);
    const startsAt = date(b.startsAt);
    const expiresAt = date(b.expiresAt);

    if (!title || title.length > 80) return { error: 'Title is required (max 80 characters)' };
    if (!message || message.length > 280) return { error: 'Message is required (max 280 characters)' };
    if (!(ANNOUNCEMENT_TYPES as readonly string[]).includes(type)) return { error: 'Unknown type' };
    if (link && !/^(https:\/\/|\/)/.test(link)) return { error: 'Link must start with https:// or /' };
    if (apps.some((a) => !(ANNOUNCEMENT_APPS as readonly string[]).includes(a))) return { error: 'Unknown site' };
    if ((startsAt && isNaN(+startsAt)) || (expiresAt && isNaN(+expiresAt))) return { error: 'Invalid date' };
    if (startsAt && expiresAt && expiresAt <= startsAt) return { error: 'End must be after start' };
    return { data: { title, message, type, link, apps, startsAt, expiresAt } };
}
