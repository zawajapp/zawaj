import { SETTING_KEYS, type SettingKey } from '@/lib/settings/limits';

/** For a «setting changed» entry of the history: which setting, from which value to which. */
export function settingChange(action: string, details: unknown): { key: SettingKey; from: number | null; to: number } | null {
  if (action !== 'set_setting' || !details || typeof details !== 'object') return null;
  const d = details as Record<string, unknown>;
  if (!SETTING_KEYS.includes(d.key as SettingKey) || typeof d.to !== 'number') return null;
  return { key: d.key as SettingKey, from: typeof d.from === 'number' ? d.from : null, to: d.to };
}
