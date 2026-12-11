'use server';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';

export type IntroError =
  | 'message_length' | 'message_contact' | 'already_open' | 'they_asked_you' | 'wait'
  | 'too_many_pending' | 'forbidden' | 'not_pending' | 'ended_wait' | 'generic';
export type IntroResult = { ok: true } | { ok: false; error: IntroError };

const CODES: IntroError[] = ['message_length', 'message_contact', 'already_open', 'they_asked_you', 'ended_wait', 'wait', 'too_many_pending', 'not_pending'];
const fail = (m: string): IntroResult => {
  const code = CODES.find((c) => m.includes(c));
  if (code) return { ok: false, error: code };
  if (/forbidden|not_found|42501/.test(m)) return { ok: false, error: 'forbidden' };
  return { ok: false, error: 'generic' };
};

async function call(fn: string, args: Record<string, unknown>): Promise<IntroResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return fail(error.message);
  revalidatePath('/[locale]/app', 'layout');
  return { ok: true };
}

export const sendIntro = async (target: string, message: string) => call('send_intro', { target, message });
export const answerIntro = async (intro: string, accept: boolean) => call('answer_intro', { intro, accept });
export const withdrawIntro = async (intro: string) => call('withdraw_intro', { intro });
