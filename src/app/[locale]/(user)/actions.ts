'use server';
import { redirect } from '@/i18n/navigation';
import { createServerClient } from '@/lib/supabase/server';
import type { Locale } from '@/i18n/config';

export type RedeemState = { error?: 'wrong' | 'tooMany' };

export async function redeemCode(locale: Locale, _prev: RedeemState, form: FormData): Promise<RedeemState> {
  const supabase = await createServerClient();
  const { data, error } = await supabase.rpc('redeem_activation_code', { code: String(form.get('code') ?? '') });
  if (error) return { error: /too_many_attempts/.test(error.message) ? 'tooMany' : 'wrong' };
  if (!data) return { error: 'wrong' };
  redirect({ href: '/app', locale });
  return {};
}
