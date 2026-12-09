import { NextResponse, type NextRequest } from 'next/server';
import createIntlMiddleware from 'next-intl/middleware';
import { createServerClient } from '@supabase/ssr';
import { routing } from './i18n/routing';
import { isLocale } from './i18n/config';
import { resolveRoute } from './lib/auth/routing';
import { readSession } from './lib/auth/session';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './lib/supabase/env';

const intl = createIntlMiddleware(routing);

export default async function proxy(request: NextRequest) {
  const response = intl(request);
  // next-intl is redirecting (e.g. adding the locale prefix): let it.
  if (response.headers.get('location')) return response;

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => response.cookies.set(name, value, options)),
    },
  });

  const session = await readSession(supabase);
  const path = request.nextUrl.pathname;
  const target = resolveRoute(path, session);
  if (!target) return response;

  const first = path.split('/')[1];
  const locale = isLocale(first) ? first : routing.defaultLocale;
  const redirect = NextResponse.redirect(new URL(`/${locale}${target}`, request.url));
  response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
  return redirect;
}

export const config = {
  matcher: '/((?!api|auth|_next|_vercel|.*\\..*).*)',
};
