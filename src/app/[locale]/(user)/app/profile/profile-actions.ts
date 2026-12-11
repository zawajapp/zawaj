'use server';
import { revalidatePath } from 'next/cache';
import { createServerClient } from '@/lib/supabase/server';
import { ProfileInput } from '@/lib/profile/schema';
import { normalizeWhatsapp } from '@/lib/intros/rules';

export type ProfileState = {
  ok?: 'saved' | 'submitted';
  error?: 'invalid' | 'photos_required' | 'too_young' | 'consent' | 'locked_field' | 'whatsapp' | 'contact_in_profile' | 'generic';
  fields?: string[];
};

const dbError = (message: string): ProfileState['error'] => {
  for (const code of ['photos_required', 'too_young', 'locked_field', 'contact_in_profile'] as const) if (message.includes(code)) return code;
  return 'generic';
};

/** Saves the member's profile; with intent=submit it also sends it for checking. */
export async function saveProfile(_prev: ProfileState, form: FormData): Promise<ProfileState> {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'generic' };
  const { data: existing } = await supabase
    .from('profiles')
    .select('sex, birth_date, approved_once, consent_at')
    .eq('user_id', user.id)
    .maybeSingle();

  const raw = Object.fromEntries(form.entries());
  // Once verified, sex and date of birth are shown locked (disabled fields are not sent).
  if (existing?.approved_once) {
    raw.sex = existing.sex;
    raw.birthDate = existing.birth_date;
  }
  const parsed = ProfileInput.safeParse(raw);
  if (!parsed.success) return { error: 'invalid', fields: [...new Set(parsed.error.issues.map((i) => String(i.path[0])))] };
  const p = parsed.data;
  const rawPhone = String(form.get('whatsapp') ?? '').trim();
  const whatsapp = rawPhone ? normalizeWhatsapp(rawPhone) : null;
  if (rawPhone && !whatsapp) return { error: 'whatsapp', fields: ['whatsapp'] };
  const intent = form.get('intent') === 'submit' ? 'submit' : 'save';
  if (intent === 'submit' && !existing?.consent_at && form.get('consent') !== 'on') return { error: 'consent' };

  const row = {
    display_name: p.displayName,
    show_real_name: p.showRealName,
    sex: p.sex,
    birth_date: p.birthDate,
    marital_past: p.maritalPast,
    children_count: p.childrenCount,
    wants_children: p.wantsChildren,
    willing_to_move: p.willingToMove,
    practice: p.practice,
    job: p.job,
    about: p.about,
  };
  const { error } = existing
    ? await supabase.from('profiles').update(row).eq('user_id', user.id)
    : await supabase.from('profiles').insert({ user_id: user.id, ...row });
  if (error) return { error: dbError(error.message) };
  // The number lives in its own table that only its owner can read.
  const { error: contactError } = await supabase
    .from('member_contacts')
    .upsert({ user_id: user.id, whatsapp, updated_at: new Date().toISOString() });
  if (contactError) return { error: 'generic' };

  if (intent === 'submit') {
    const { error: submitError } = await supabase.rpc('submit_profile');
    if (submitError) return { error: dbError(submitError.message) };
  }
  revalidatePath('/[locale]/app', 'layout');
  return { ok: intent === 'submit' ? 'submitted' : 'saved' };
}
