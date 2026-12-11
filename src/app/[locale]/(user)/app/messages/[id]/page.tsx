import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import type { ChatMessage, ChatState } from '../../chat-actions';
import { Conversation } from './Conversation';

export default async function ConversationPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createServerClient();
  const [{ data: state, error }, { data: messages }] = await Promise.all([
    supabase.rpc('conversation_state', { intro: id }),
    supabase.rpc('get_messages', { intro: id, p_after: null }),
  ]);
  if (error || !state) notFound();
  return <Conversation intro={id} initialState={state as ChatState} initialMessages={(messages ?? []) as ChatMessage[]} />;
}
