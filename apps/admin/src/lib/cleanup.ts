import { prisma } from '@riocut/db';
import { getSettings } from './settings';

export type CleanupResult = Record<string, number> & { ms: number };

const ago = (ms: number) => new Date(Date.now() - ms);
const DAY = 864e5;

/** Deletes data past its retention (Settings → General). Safe to run any time; idempotent. */
export async function runCleanup(): Promise<CleanupResult> {
    const t = Date.now();
    const s = await getSettings();
    const reports = ago(s.reportRetentionDays * DAY);
    const [analytics, videoReports, sportsReports, langReports, viewers, rooms, notifications, announcements, dismissals] = await Promise.all([
        prisma.analyticsEvent.deleteMany({ where: { createdAt: { lt: ago(s.analyticsRetentionDays * DAY) } } }),
        prisma.videoProviderReport.deleteMany({ where: { createdAt: { lt: reports } } }),
        prisma.sportsSourceReport.deleteMany({ where: { createdAt: { lt: reports } } }),
        prisma.titleLanguageReport.deleteMany({ where: { createdAt: { lt: reports } } }),
        prisma.liveViewer.deleteMany({ where: { lastSeen: { lt: ago(DAY) } } }),
        prisma.watchRoom.updateMany({ where: { isActive: true, lastActiveAt: { lt: ago(s.roomIdleHours * 36e5) } }, data: { isActive: false } }),
        prisma.notification.deleteMany({ where: { isRead: true, createdAt: { lt: ago(s.notificationRetentionDays * DAY) } } }),
        prisma.systemNotification.updateMany({ where: { isActive: true, expiresAt: { lt: new Date() } }, data: { isActive: false } }),
        prisma.inboxDismissal.deleteMany({ where: { dismissedAt: { lt: reports } } }),
    ]);
    return {
        analytics: analytics.count, videoReports: videoReports.count, sportsReports: sportsReports.count, langReports: langReports.count,
        viewers: viewers.count, roomsClosed: rooms.count, notifications: notifications.count, announcementsExpired: announcements.count,
        dismissals: dismissals.count, ms: Date.now() - t,
    };
}

const LAST_KEY = 'admin.lastCleanup';

/** Runs cleanup and stores the result for System status. */
export async function runAndRecordCleanup(by: string | null = null) {
    const result = await runCleanup();
    const value = JSON.stringify({ at: new Date().toISOString(), by, result });
    await prisma.appSetting.upsert({ where: { key: LAST_KEY }, create: { key: LAST_KEY, value, updatedBy: by }, update: { value, updatedBy: by } });
    return result;
}

export async function lastCleanup(): Promise<{ at: string; by: string | null; result: CleanupResult } | null> {
    const row = await prisma.appSetting.findUnique({ where: { key: LAST_KEY } });
    try { return row ? JSON.parse(row.value) : null; } catch { return null; }
}
