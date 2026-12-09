'use server';
import { headers } from 'next/headers';
import { z } from 'zod';
import { redirect } from '@/i18n/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { readSession } from '@/lib/auth/session';
import { resolveRoute } from '@/lib/auth/routing';
import type { Locale } from '@/i18n/config';

export type FormState = { error?: 'invalid' | 'emailTaken' | 'weakPassword' | 'cityRequired' | 'generic'; done?: boolean };

export async function login(locale: Locale, _prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get('email') ?? '').trim();
  const password = String(form.get('password') ?? '');
  const supabase = await createServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: 'invalid' };
  const target = resolveRoute('/login', await readSession(supabase)) ?? '/app';
  redirect({ href: target, locale });
  return {};
}

const RegisterInput = z.object({
  email: z.string().trim().email(),
  password: z.string().min(10),
  cityId: z.string().uuid(),
});

export async function register(locale: Locale, _prev: FormState, form: FormData): Promise<FormState> {
  const parsed = RegisterInput.safeParse({
    email: form.get('email'),
    password: form.get('password'),
    cityId: form.get('cityId'),
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return { error: field === 'password' ? 'weakPassword' : field === 'cityId' ? 'cityRequired' : 'invalid' };
  }
  const { email, password, cityId } = parsed.data;
  const supabase = await createServerClient();
  const { data: city } = await supabase
    .from('cities')
    .select('center_info_ar, center_info_fr, center_info_en')
    .eq('id', cityId)
    .maybeSingle();
  if (!city) return { error: 'cityRequired' };

  const origin = (await headers()).get('origin') ?? '';
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/${locale}/login`,
      data: { city_id: cityId, lang: locale, center_info: city[`center_info_${locale}`] },
    },
  });
  if (error) {
    // The database refuses banned emails; say no more than that the email can't be used.
    if (/database error|banned/i.test(error.message)) return { error: 'emailTaken' };
    if (/password/i.test(error.message)) return { error: 'weakPassword' };
    return { error: 'generic' };
  }
  return { done: true };
}

export async function signOut(locale: Locale) {
  const supabase = await createServerClient();
  await supabase.auth.signOut();
  redirect({ href: '/login', locale });
}
