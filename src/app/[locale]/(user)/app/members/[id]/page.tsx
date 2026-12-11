import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ArrowLeft, Lock } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cityName, type City } from '@/lib/auth/staff';
import { createServerClient } from '@/lib/supabase/server';
import { IntroActions } from './IntroActions';
import { MemberPhotos } from './MemberPhotos';
import { getMySex } from '@/lib/profile/my-sex';
import { otherSex, toneClass } from '@/lib/profile/tone';

type Member = {
  user_id: string; name: string; age: number; city_id: string;
  marital_past: string | null; children_count: number | null; wants_children: string | null;
  willing_to_move: string | null; practice: string | null; job: string | null; about: string | null;
  photos: string[]; relation: 'none' | 'sent' | 'received' | 'mutual' | 'declined_wait' | 'ended_wait'; intro_id: string | null; conversation_id: string | null;
  dating: boolean; me_dating: boolean;
};

export default async function MemberPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await getTranslations('member.member');
  const tp = await getTranslations('member.profile');
  const loc = await getLocale();
  const supabase = await createServerClient();
  const tone = toneClass(otherSex(await getMySex(supabase)));
  const { data, error } = await supabase.rpc('get_member', { target: id });
  if (error || !data) notFound();
  const m = data as Member;
  const { data: city } = await supabase.from('cities').select('*').eq('id', m.city_id).maybeSingle();
  const conversationId = m.conversation_id ?? null;
  const rows: [string, string | null][] = [
    [tp('maritalPast'), m.marital_past && tp(`maritalOptions.${m.marital_past}` as 'maritalOptions.never')],
    [tp('childrenCount'), m.children_count === null ? null : String(m.children_count)],
    [tp('wantsChildren'), m.wants_children && tp(`yesNoMaybe.${m.wants_children}` as 'yesNoMaybe.yes')],
    [tp('practice'), m.practice && tp(`practiceOptions.${m.practice}` as 'practiceOptions.moderate')],
    [tp('willingToMove'), m.willing_to_move && tp(`yesNoMaybe.${m.willing_to_move}` as 'yesNoMaybe.yes')],
    [tp('job'), m.job],
  ];
  const mutual = m.relation === 'mutual';

  return (
    <div className={`page-in space-y-5 pb-36 ${tone}`}>
      <Link href="/app/discover" className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-soft hover:text-ink">
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        {t('back')}
      </Link>
      <article className="overflow-hidden rounded-3xl border border-mist bg-surface">
        <MemberPhotos photos={m.photos} albumLabel={mutual && m.photos.length > 1 ? t('album', { count: m.photos.length }) : null} albumNotice={t('albumNotice')} />
        <div className="h-1.5 bg-(--tone)" aria-hidden="true" />
        <div className="space-y-4 p-6">
          <div>
            <h1 className="font-display text-3xl text-(--tone-ink)">
              <bdi>{m.name}</bdi>
              <span className="ms-2 font-sans text-xl font-normal text-ink-soft"><bdi>{t('years', { age: m.age })}</bdi></span>
            </h1>
            {city && <p className="mt-1 text-ink-soft">{cityName(city as City, loc)}</p>}
          </div>
          {!mutual && (
            <p className="flex items-start gap-2 text-xs text-ink-soft">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {t('albumLocked')}
            </p>
          )}
          {m.about && (
            <div>
              <h2 className="text-xs text-ink-soft">{t('about')}</h2>
              <p dir="auto" className="mt-1 whitespace-pre-line text-start leading-relaxed text-ink">{m.about}</p>
            </div>
          )}
          {rows.some(([, v]) => v) && (
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {rows.filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="border-t border-mist pt-3">
                  <dt className="text-xs text-ink-soft">{k}</dt>
                  <dd className="text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </article>
      <IntroActions target={m.user_id} relation={m.relation} introId={m.intro_id} conversationId={conversationId} dating={m.dating} meDating={m.me_dating} />
    </div>
  );
}
