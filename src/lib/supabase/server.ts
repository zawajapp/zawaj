import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient as createSsrClient } from '@supabase/ssr';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './env';

/** Supabase client for Server Components and Server Actions, acting as the signed-in person. */
export async function createServerClient() {
  const store = await cookies();
  return createSsrClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}
