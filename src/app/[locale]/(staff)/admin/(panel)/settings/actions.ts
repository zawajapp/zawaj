'use server';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { settingFail, type SettingResult } from '@/lib/settings/errors';
import type { SettingKey } from '@/lib/settings/limits';

export async function saveSetting(key: SettingKey, value: number): Promise<SettingResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc('set_setting', { p_key: key, p_value: value });
  if (error) return settingFail(error.message);
  revalidatePath('/[locale]/admin/settings', 'page');
  return { ok: true };
}
