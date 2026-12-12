'use server';
import { headers } from 'next/headers';
import { redirect } from '@/i18n/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { readSession } from '@/lib/auth/session';
import { resolveRoute } from '@/lib/auth/routing';
import type { Locale } from '@/i18n/config';
import { cleanName, isValidName } from '@/lib/auth/names';
import { RegisterInput, registerError } from '@/lib/auth/register-input';
import { signUpErrorToState, type SignUpState } from '@/lib/auth/signup-errors';

export type FormState = SignUpState;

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



export async function register(locale: Locale, _prev: FormState, form: FormData): Promise<FormState> {
  const parsed = RegisterInput.safeParse({
    email: form.get('email'),
    password: form.get('password'),
    cityId: form.get('cityId'),
    terms: form.get('terms'),
  });
  if (!parsed.success) return { error: registerError(parsed.error) };
  const firstName = String(form.get('firstName') ?? '');
  const lastName = String(form.get('lastName') ?? '');
  // Checked here: the database refuses bad names too, but its error can't be told apart from a banned email.
  if (!isValidName(firstName) || !isValidName(lastName)) return { error: 'names' };
  const { email, password, cityId } = parsed.data;
  const supabase = await createServerClient();
  const { data: city } = await supabase
    .from('cities')
    .select('center_info_ar, center_info_fr, center_info_en')
    .eq('id', cityId)
    .maybeSingle();
  if (!city) return { error: 'cityRequired' };

  const origin = (await headers()).get('origin') ?? '';
  const { data: signUp, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/${locale}/login`,
      data: { city_id: cityId, lang: locale, first_name: cleanName(firstName), last_name: cleanName(lastName), center_info: city[`center_info_${locale}`], terms_accepted_at: new Date().toISOString() },
    },
  });
  if (error) return signUpErrorToState(error.message);
  // With email confirmation turned off, Supabase signs the person in straight away:
  // send them to the activation screen, which explains where to get their code.
  if (signUp.session) redirect({ href: '/activate', locale });
  return { done: true };
}

export async function signOut(locale: Locale) {
  const supabase = await createServerClient();
  await supabase.auth.signOut();
  redirect({ href: '/login', locale });
}
