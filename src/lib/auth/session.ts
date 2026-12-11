import type { SupabaseClient } from '@supabase/supabase-js';
import type { Session } from './routing';

/** Reads role, status and assurance level of whoever the client is signed in as. */
export async function readSession(supabase: SupabaseClient): Promise<Session> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { role: null, status: null, aal: 'aal1', mfaEnrolled: false };
  const [{ data: account }, { data: aal }] = await Promise.all([
    supabase.from('accounts').select('role, status').eq('id', user.id).maybeSingle(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  return {
    role: account?.role ?? null,
    status: account?.status ?? null,
    aal: aal?.currentLevel === 'aal2' ? 'aal2' : 'aal1',
    // nextLevel is aal2 only once a factor is verified for this account.
    mfaEnrolled: aal?.nextLevel === 'aal2',
    // app_metadata can only be written with the service key, never by the user.
    mustChangePassword: user.app_metadata?.must_change_password === true,
  };
}
