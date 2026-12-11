import 'server-only';
import { createServerClient } from '@/lib/supabase/server';

export type ReviewStatus = 'draft' | 'in_review' | 'approved' | 'returned';
export type MyProfile = {
  display_name: string;
  show_real_name: boolean;
  sex: 'male' | 'female';
  birth_date: string;
  marital_past: string | null;
  children_count: number | null;
  wants_children: string | null;
  willing_to_move: string | null;
  practice: string | null;
  job: string | null;
  about: string | null;
  consent_at: string | null;
  review_status: ReviewStatus;
  review_note: string | null;
  approved_once: boolean;
};
export type MyPhoto = { id: string; position: number; is_main: boolean };

/** Everything the member area needs about the signed-in member, read with their own session (RLS). */
export async function loadMe() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: account }, { data: profile }, { data: photos }, { data: contact }] = await Promise.all([
    supabase.from('accounts').select('first_name, last_name, city_id').eq('id', user.id).maybeSingle(),
    supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('photos').select('id, position, is_main').eq('user_id', user.id).order('position'),
    supabase.from('member_contacts').select('whatsapp').eq('user_id', user.id).maybeSingle(),
  ]);
  return {
    userId: user.id,
    firstName: (account?.first_name as string | null) ?? '',
    lastName: (account?.last_name as string | null) ?? '',
    cityId: (account?.city_id as string | null) ?? null,
    profile: (profile as MyProfile | null) ?? null,
    photos: (photos as MyPhoto[] | null) ?? [],
    whatsapp: (contact?.whatsapp as string | null) ?? '',
  };
}
