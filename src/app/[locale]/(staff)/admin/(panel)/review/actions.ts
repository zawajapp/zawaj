'use server';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';

export type ReviewResult = { ok: true } | { ok: false; error: 'note_required' | 'forbidden' | 'not_in_review' | 'generic' };

const fail = (m: string): ReviewResult => {
  for (const code of ['note_required', 'not_in_review'] as const) if (m.includes(code)) return { ok: false, error: code };
  if (/forbidden|42501/.test(m)) return { ok: false, error: 'forbidden' };
  return { ok: false, error: 'generic' };
};

async function review(target: string, approve: boolean, note: string | null): Promise<ReviewResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc('review_profile', { target, approve, note });
  if (error) return fail(error.message);
  revalidatePath('/[locale]/admin', 'layout');
  return { ok: true };
}

export const approveProfile = async (target: string) => review(target, true, null);
export const returnProfile = async (target: string, note: string) => review(target, false, note);
