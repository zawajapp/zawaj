'use server';
import { createServerClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

/** Sets the signed-in person's own password and, if they had a provisional one, marks it as replaced. */
export async function setOwnPassword(password: string): Promise<{ ok: boolean }> {
  if (typeof password !== 'string' || password.length < 10) return { ok: false };
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { ok: false };
  if (user.app_metadata?.must_change_password) {
    const { error: flagError } = await createAdminClient().auth.admin.updateUserById(user.id, {
      app_metadata: { must_change_password: false },
    });
    if (flagError) return { ok: false };
  }
  return { ok: true };
}
