// The rules the owner can change from the panel, and the safe range of each.
// The database enforces the same ranges in set_setting (0017_ajustes_realtime.sql).
export const SETTING_KEYS = ['end_wait_hours', 'messages_per_minute', 'inactive_days', 'declined_wait_days', 'max_pending'] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];
export type PublicSettings = Record<SettingKey, number>;

export const SETTING_LIMITS: Record<SettingKey, { min: number; max: number }> = {
  end_wait_hours: { min: 0, max: 720 },
  messages_per_minute: { min: 5, max: 120 },
  inactive_days: { min: 7, max: 365 },
  declined_wait_days: { min: 0, max: 365 },
  max_pending: { min: 1, max: 20 },
};

export const DEFAULT_SETTINGS: PublicSettings = {
  end_wait_hours: 24,
  messages_per_minute: 30,
  inactive_days: 30,
  declined_wait_days: 30,
  max_pending: 5,
};
