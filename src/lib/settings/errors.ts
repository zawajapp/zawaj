export type SettingResult = { ok: true } | { ok: false; error: 'out_of_range' | 'forbidden' | 'generic' };

export function settingFail(m: string): SettingResult {
  if (m.includes('out_of_range')) return { ok: false, error: 'out_of_range' };
  if (/forbidden|42501/.test(m)) return { ok: false, error: 'forbidden' };
  return { ok: false, error: 'generic' };
}
