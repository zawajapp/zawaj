import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Sex } from './tone';

/** The signed-in member's sex (from their own profile), or null when they have no profile yet. */
export async function getMySex(supabase: SupabaseClient): Promise<Sex | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from('profiles').select('sex').eq('user_id', user.id).maybeSingle();
  return (data?.sex as Sex | undefined) ?? null;
}
