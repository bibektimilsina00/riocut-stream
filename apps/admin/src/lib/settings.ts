import { prisma } from '@riocut/db';

/**
 * Operator settings stored in AppSetting (key `admin.<name>`). Each one is read by real code:
 * the retention values drive the daily cleanup job (lib/cleanup.ts).
 */
export const SETTINGS = {
    analyticsRetentionDays: { label: 'Keep raw analytics for', unit: 'days', default: 180, min: 30, max: 730 },
    reportRetentionDays: { label: 'Keep playback and source reports for', unit: 'days', default: 90, min: 7, max: 365 },
    roomIdleHours: { label: 'Close watch rooms idle for', unit: 'hours', default: 12, min: 1, max: 168 },
    notificationRetentionDays: { label: 'Delete read notifications after', unit: 'days', default: 60, min: 7, max: 365 },
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type Settings = Record<SettingKey, number>;

const dbKey = (k: SettingKey) => `admin.${k}`;

export async function getSettings(): Promise<Settings> {
    const rows = await prisma.appSetting.findMany({ where: { key: { in: Object.keys(SETTINGS).map((k) => dbKey(k as SettingKey)) } } });
    const stored = new Map(rows.map((r) => [r.key, Number(r.value)]));
    return Object.fromEntries(
        (Object.keys(SETTINGS) as SettingKey[]).map((k) => {
            const v = stored.get(dbKey(k));
            return [k, Number.isFinite(v) ? v : SETTINGS[k].default];
        }),
    ) as Settings;
}

/** Validates and saves; returns an error message for the first bad value. */
export async function saveSettings(patch: Record<string, unknown>, adminId: string): Promise<{ error?: string; changed: string[] }> {
    const changed: string[] = [];
    const current = await getSettings();
    const writes = [];
    for (const [k, raw] of Object.entries(patch)) {
        if (!(k in SETTINGS)) return { error: `Unknown setting ${k}`, changed };
        const def = SETTINGS[k as SettingKey];
        const v = Number(raw);
        if (!Number.isInteger(v) || v < def.min || v > def.max) return { error: `${def.label}: enter ${def.min}–${def.max} ${def.unit}`, changed };
        if (v === current[k as SettingKey]) continue;
        changed.push(`${k} ${current[k as SettingKey]} → ${v}`);
        writes.push(prisma.appSetting.upsert({ where: { key: dbKey(k as SettingKey) }, create: { key: dbKey(k as SettingKey), value: String(v), updatedBy: adminId }, update: { value: String(v), updatedBy: adminId } }));
    }
    await prisma.$transaction(writes);
    return { changed };
}
