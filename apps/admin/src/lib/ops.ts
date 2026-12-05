import { prisma } from '@riocut/db';

/**
 * Operator switches that aren't plain numbers (those live in settings.ts). Stored as JSON in
 * AppSetting. `moderation` is also read by the sports and blog sites (@riocut/services).
 */
export type HealthConfig = { enabled: boolean; autoFailover: boolean };
export type NotifyConfig = {
    telegramToken: string; telegramChat: string;
    resendKey: string; emailFrom: string; emailTo: string;
    alerts: boolean; digest: boolean;
};
export type ModerationConfig = { holdFirst: 'off' | 'guests' | 'all'; bannedWords: string[]; hideAfterReports: number };

export const DEFAULTS = {
    'admin.health': { enabled: true, autoFailover: false } as HealthConfig,
    'admin.notify': { telegramToken: '', telegramChat: '', resendKey: '', emailFrom: '', emailTo: '', alerts: true, digest: true } as NotifyConfig,
    moderation: { holdFirst: 'off', bannedWords: [], hideAfterReports: 3 } as ModerationConfig,
};
export type OpsKey = keyof typeof DEFAULTS;

export async function getOps<K extends OpsKey>(key: K): Promise<(typeof DEFAULTS)[K]> {
    const row = await prisma.appSetting.findUnique({ where: { key } });
    try { return { ...DEFAULTS[key], ...(row ? JSON.parse(row.value) : {}) }; } catch { return DEFAULTS[key]; }
}

export async function setOps<K extends OpsKey>(key: K, value: (typeof DEFAULTS)[K], by: string | null) {
    const v = JSON.stringify(value);
    await prisma.appSetting.upsert({ where: { key }, create: { key, value: v, updatedBy: by }, update: { value: v, updatedBy: by } });
}

/** Last time a scheduled job ran, so restarts don't re-send. */
export async function getStamp(key: string): Promise<Date | null> {
    const row = await prisma.appSetting.findUnique({ where: { key } });
    return row ? new Date(row.value) : null;
}
export const setStamp = (key: string, at = new Date()) =>
    prisma.appSetting.upsert({ where: { key }, create: { key, value: at.toISOString() }, update: { value: at.toISOString() } });

/** System actions (failover etc.) go to the audit log under this actor. */
export const systemAudit = (action: string, target: { type: string; id?: string | null }, summary: string) =>
    prisma.adminAuditLog.create({ data: { actorId: null, actorEmail: 'system', action, targetType: target.type, targetId: target.id ?? null, summary } }).catch(() => null);
