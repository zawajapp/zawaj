'use server';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { chatFail, type ChatResult } from '@/lib/intros/errors';

export type { ChatError, ChatResult } from '@/lib/intros/errors';
export type ChatMessage = { id: string; mine: boolean; body: string; created_at: string };
export type ChatState = {
  other_id: string; other_name: string | null; other_main_photo: string | null; status: 'accepted' | 'ended';
  ended_by_me: boolean | null; open: boolean; paused: boolean; i_dating_here: boolean; i_shared: boolean; they_shared: boolean; my_whatsapp_set: boolean; other_whatsapp?: string;
};

async function call(fn: string, args: Record<string, unknown>): Promise<ChatResult> {
  const supabase = await createServerClient();
  const { error } = await supabase.rpc(fn, args);
  if (error) return chatFail(error.message);
  revalidatePath('/[locale]/app', 'layout');
  return { ok: true };
}

/** New messages since `after`, plus the current state (open, shared contacts). Used by the 5-second poll. */
export async function pollConversation(intro: string, after: string | null): Promise<{ messages: ChatMessage[]; state: ChatState | null }> {
  const supabase = await createServerClient();
  const [{ data: messages }, { data: state }] = await Promise.all([
    supabase.rpc('get_messages', { intro, p_after: after }),
    supabase.rpc('conversation_state', { intro }),
  ]);
  return { messages: (messages ?? []) as ChatMessage[], state: (state as ChatState | null) ?? null };
}

export const sendMessage = async (intro: string, body: string) => call('send_message', { intro, body });
export const shareContact = async (intro: string, on: boolean) => call('share_contact', { intro, on_: on });
export const setDating = async (intro: string) => call('set_dating', { intro });
export const stopDating = async () => call('stop_dating', {});
export const endConversation = async (intro: string) => call('end_conversation', { intro });
export const reportMember = async (target: string, intro: string | null, reason: string, note: string, messageIds: string[]) =>
  call('report_member', { target, intro, reason, note: note.trim() || null, message_ids: messageIds });
