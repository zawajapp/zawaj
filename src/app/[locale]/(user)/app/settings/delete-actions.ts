'use server';
import { createClient } from '@supabase/supabase-js';
import { redirect } from '@/i18n/navigation';
import type { Locale } from '@/i18n/config';
import { createAdminClient } from '@/lib/supabase/admin';
import { createServerClient } from '@/lib/supabase/server';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase/env';
import { parseDeleteError, type DeleteError } from '@/lib/profile/delete-errors';

/**
 * Deletes the signed-in member and everything that belongs to them, after checking their password again.
 * Photo files go first, then the account: the database removes the rest (profile, requests, both sides of
 * every conversation). Staff accounts are managed from the panel and cannot use this.
 */
export async function deleteMyAccount(locale: Locale, password: string): Promise<{ ok: false; error: DeleteError }> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return { ok: false, error: 'generic' };
  const { data: account } = await supabase.from('accounts').select('role').eq('id', user.id).maybeSingle();
  if (account?.role !== 'user') return { ok: false, error: 'generic' };

  // A separate client that keeps no session, only to check the password.
  const check = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: passwordError } = await check.auth.signInWithPassword({ email: user.email, password });
  if (passwordError) return { ok: false, error: parseDeleteError(passwordError.message) };

  const admin = createAdminClient();
  const bucket = admin.storage.from('photos');
  const { data: rows } = await admin.from('photos').select('storage_path').eq('user_id', user.id);
  const { data: files } = await bucket.list(user.id, { limit: 1000 });
  const paths = [...new Set([...(rows ?? []).map((r) => r.storage_path as string), ...(files ?? []).map((f) => `${user.id}/${f.name}`)])];
  if (paths.length) {
    const { error } = await bucket.remove(paths);
    if (error) return { ok: false, error: 'generic' };
  }
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) return { ok: false, error: 'generic' };

  await supabase.auth.signOut().catch(() => undefined);
  redirect({ href: { pathname: '/login', query: { deleted: '1' } }, locale });
  return { ok: false, error: 'generic' }; // unreachable: redirect throws
}
