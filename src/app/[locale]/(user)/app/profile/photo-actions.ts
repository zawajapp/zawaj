'use server';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

type Result = { ok: boolean };
const refresh = () => revalidatePath('/[locale]/app', 'layout');

/** Removes the row with the member's own session (RLS), then the file. */
export async function deletePhoto(id: string): Promise<Result> {
  const supabase = await createServerClient();
  const { data: row } = await supabase.from('photos').select('storage_path, is_main').eq('id', id).maybeSingle();
  if (!row) return { ok: false };
  const { error } = await supabase.from('photos').delete().eq('id', id);
  if (error) return { ok: false };
  await createAdminClient().storage.from('photos').remove([row.storage_path]);
  if (row.is_main) {
    const { data: first } = await supabase.from('photos').select('id').order('position').limit(1);
    if (first?.[0]) await supabase.from('photos').update({ is_main: true }).eq('id', first[0].id);
  }
  refresh();
  return { ok: true };
}

export async function setMainPhoto(id: string): Promise<Result> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  // Unset first: only one main photo per member is allowed.
  await supabase.from('photos').update({ is_main: false }).eq('user_id', user.id).eq('is_main', true);
  const { error } = await supabase.from('photos').update({ is_main: true }).eq('id', id);
  refresh();
  return { ok: !error };
}

export async function reorderPhotos(ids: string[]): Promise<Result> {
  if (!Array.isArray(ids) || ids.length > 8) return { ok: false };
  const supabase = await createServerClient();
  for (const [i, id] of ids.entries()) {
    const { error } = await supabase.from('photos').update({ position: i + 1 }).eq('id', id);
    if (error) return { ok: false };
  }
  refresh();
  return { ok: true };
}
