'use server';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { introFail, type IntroResult } from '@/lib/intros/errors';

export type { IntroError, IntroResult } from '@/lib/intros/errors';

async function call(fn: string, args: Record<string, unknown>): Promise<IntroResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return introFail(error.message);
  revalidatePath('/[locale]/app', 'layout');
  return { ok: true };
}

export const sendIntro = async (target: string, message: string) => call('send_intro', { target, message });
export const answerIntro = async (intro: string, accept: boolean) => call('answer_intro', { intro, accept });
export const withdrawIntro = async (intro: string) => call('withdraw_intro', { intro });
