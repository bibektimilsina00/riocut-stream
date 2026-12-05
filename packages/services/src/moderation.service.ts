import { prisma } from '@riocut/db';

/**
 * Comment moderation set in the admin (Settings → Moderation, AppSetting key `moderation`):
 *  - banned words: a comment containing one is held for review instead of posted
 *  - hold first comment: off | guests | all — an author's first comment waits for approval
 *  - hide after N reports: viewers' reports hide a comment until an admin decides
 */
export type ModerationConfig = { holdFirst: 'off' | 'guests' | 'all'; bannedWords: string[]; hideAfterReports: number };
const DEFAULT: ModerationConfig = { holdFirst: 'off', bannedWords: [], hideAfterReports: 3 };

let cache: { at: number; v: ModerationConfig } | null = null;
export async function getModerationConfig(): Promise<ModerationConfig> {
    if (cache && Date.now() - cache.at < 60_000) return cache.v;
    const row = await prisma.appSetting.findUnique({ where: { key: 'moderation' } }).catch(() => null);
    let v = DEFAULT;
    try { v = { ...DEFAULT, ...(row ? JSON.parse(row.value) : {}) }; } catch { /* keep default */ }
    cache = { at: Date.now(), v };
    return v;
}

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function containsBanned(text: string, words: string[]): boolean {
    const list = words.map((w) => w.trim()).filter(Boolean);
    if (!list.length) return false;
    return new RegExp(`(^|[^\\p{L}\\p{N}])(${list.map(escape).join('|')})(?=$|[^\\p{L}\\p{N}])`, 'iu').test(text);
}

/** Decide whether a new comment is posted or held. `hasApproved` = author already has a visible comment. */
export async function screenComment(text: string, author: { isGuest: boolean }, hasApproved: () => Promise<boolean>): Promise<'visible' | 'pending'> {
    const cfg = await getModerationConfig();
    if (containsBanned(text, cfg.bannedWords)) return 'pending';
    if (cfg.holdFirst === 'all' || (cfg.holdFirst === 'guests' && author.isGuest)) return (await hasApproved()) ? 'visible' : 'pending';
    return 'visible';
}

export const REPORT_REASONS = ['spam', 'abuse', 'spoiler', 'other'] as const;

/** One report per viewer per comment. Hides the comment once enough viewers report it. */
export async function reportComment(type: 'match' | 'blog', commentId: string, reporterKey: string, reason: string): Promise<{ hidden: boolean }> {
    if (!(REPORT_REASONS as readonly string[]).includes(reason)) throw new Error('Unknown reason');
    const exists = type === 'match'
        ? await prisma.matchComment.findUnique({ where: { id: commentId }, select: { id: true } })
        : await prisma.blogComment.findUnique({ where: { id: commentId }, select: { id: true } });
    if (!exists) throw new Error('Comment not found');
    await prisma.commentReport.upsert({
        where: { type_commentId_reporterKey: { type, commentId, reporterKey } },
        create: { type, commentId, reporterKey, reason }, update: { reason },
    });
    const { hideAfterReports } = await getModerationConfig();
    if (hideAfterReports > 0 && (await prisma.commentReport.count({ where: { type, commentId } })) >= hideAfterReports) {
        if (type === 'match') await prisma.matchComment.update({ where: { id: commentId }, data: { status: 'pending' } });
        else await prisma.blogComment.update({ where: { id: commentId }, data: { status: 'pending' } });
        return { hidden: true };
    }
    return { hidden: false };
}
