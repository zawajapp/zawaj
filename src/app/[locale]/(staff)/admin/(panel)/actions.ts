'use server';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { marriageFail, type MarriageResult } from '@/lib/admin/marriage-errors';

export type ActionResult = { ok: true; code?: string } | { ok: false; error: 'other_city' | 'forbidden' | 'names' | 'generic' };

function fail(message: string): ActionResult {
  if (/other_city/.test(message)) return { ok: false, error: 'other_city' };
  if (/names_required/.test(message)) return { ok: false, error: 'names' };
  if (/forbidden|permission|42501/i.test(message)) return { ok: false, error: 'forbidden' };
  return { ok: false, error: 'generic' };
}

export async function generateCode(target: string, fixCity: boolean): Promise<ActionResult> {
  const supabase = await createServerClient();
  const { data, error } = await supabase.rpc('generate_activation_code', { target, fix_city: fixCity });
  if (error) return fail(error.message);
  revalidatePath('/[locale]/admin', 'page');
  return { ok: true, code: data as string };
}

export async function setUserStatus(target: string, status: 'active' | 'deactivated'): Promise<ActionResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc('set_user_status', { target, s: status });
  if (error) return fail(error.message);
  revalidatePath('/[locale]/admin', 'page');
  return { ok: true };
}

export async function banAccount(target: string): Promise<ActionResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc('ban_account', { target });
  if (error) return fail(error.message);
  revalidatePath('/[locale]/admin', 'page');
  return { ok: true };
}

export async function setNames(target: string, first: string, last: string): Promise<ActionResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc('staff_set_names', { target, p_first: first, p_last: last });
  if (error) return fail(error.message);
  revalidatePath('/[locale]/admin', 'page');
  return { ok: true };
}

export async function markMarried(member: string, partner: string): Promise<MarriageResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc('mark_married', { member, partner });
  if (error) return marriageFail(error.message);
  revalidatePath('/[locale]/admin', 'layout');
  return { ok: true };
}

export async function unmarkMarried(member: string): Promise<MarriageResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc('unmark_married', { member });
  if (error) return marriageFail(error.message);
  revalidatePath('/[locale]/admin', 'layout');
  return { ok: true };
}
