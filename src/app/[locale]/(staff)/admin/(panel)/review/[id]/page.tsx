import { getFormatter, getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ArrowLeft, Star } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { ProtectedImage } from '@/components/ProtectedImage';
import { cityName, getStaffContext } from '@/lib/auth/staff';
import { ageFrom } from '@/lib/profile/schema';
import { createServerClient } from '@/lib/supabase/server';
import { MarriageActions } from './MarriageActions';
import { ReviewActions } from '../ReviewActions';

type Detail = {
  user_id: string; display_name: string; show_real_name: boolean; sex: 'male' | 'female'; birth_date: string;
  marital_past: string | null; children_count: number | null; wants_children: string | null; willing_to_move: string | null;
  practice: string | null; job: string | null; about: string | null; review_status: string;
  first_name: string | null; last_name: string | null; city_id: string | null; email: string; photos: string[]; main_photo: string | null;
};

export default async function ReviewDetail({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const ctx = await getStaffContext();
  if (!ctx.permissions.has('review_photos')) notFound();
  const t = await getTranslations('admin.review');
  const tp = await getTranslations('member.profile');
  const tu = await getTranslations('admin.users');
  const format = await getFormatter();
  const loc = await getLocale();
  const supabase = await createServerClient();
  const { data, error } = await supabase.rpc('staff_get_profile', { target: id });
  if (error || !data) notFound();
  const { data: marriageData } = await supabase.rpc('staff_marriage_info', { member: id });
  const marriage = marriageData as { status: string; partner_name: string | null; can_mark: boolean; can_undo: boolean } | null;
  const { data: partnerData } = marriage?.can_mark ? await supabase.rpc('marriage_partners', { member: id }) : { data: [] };
  const partners = (partnerData ?? []) as { user_id: string; name: string }[];
  const p = data as Detail;
  const opt = (v: string | null, ns: string) => (v ? tp(`${ns}.${v}` as 'sexOptions.male') : t('none'));
  const facts: [string, string][] = [
    [t('realName'), `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || t('none')],
    [t('displayName'), p.display_name],
    [t('sex'), tp(`sexOptions.${p.sex}`)],
    [t('birth'), `${format.dateTime(new Date(p.birth_date), { dateStyle: 'long' })} · ${t('age', { age: ageFrom(p.birth_date) })}`],
    [t('centre'), cityName(ctx.cities.find((c) => c.id === p.city_id), loc)],
    [t('email'), p.email],
    [tp('maritalPast'), opt(p.marital_past, 'maritalOptions')],
    [tp('childrenCount'), p.children_count === null ? t('none') : String(p.children_count)],
    [tp('wantsChildren'), opt(p.wants_children, 'yesNoMaybe')],
    [tp('practice'), opt(p.practice, 'practiceOptions')],
    [tp('willingToMove'), opt(p.willing_to_move, 'yesNoMaybe')],
    [tp('job'), p.job || t('none')],
  ];

  return (
    <div className="mx-auto max-w-4xl pb-32">
      <Link href="/admin/review" className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-soft hover:text-ink">
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        {t('back')}
      </Link>
      <h1 className="mt-2 font-display text-3xl text-ink lg:text-4xl"><bdi>{p.first_name} {p.last_name}</bdi></h1>
      <p className="mt-2">
        <span className={`rounded-full px-3 py-1 text-xs font-medium ${p.review_status === 'in_review' ? 'bg-saffron text-ink' : p.review_status === 'approved' ? 'bg-ink text-plaster' : 'bg-mist text-ink'}`}>
          {tu(`profileStatus.${p.review_status as 'draft'}`)}
        </span>
      </p>
      {p.show_real_name && <p className="mt-2 text-sm text-ink-soft">{t('showsRealName')}</p>}

      <h2 className="mt-8 font-display text-xl text-ink">{t('photos', { count: p.photos.length })}</h2>
      <p className="mt-2 rounded-xl border border-henna/30 bg-henna/5 px-3 py-2 text-sm text-ink">{t('photoRule')}</p>
      <ul className="-mx-4 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
        {p.photos.map((photo) => (
          <li key={photo} className="relative w-[78%] shrink-0 snap-center sm:w-[45%] lg:w-auto">
            <ProtectedImage src={`/api/photo/${photo}`} alt="" className="aspect-[3/4] rounded-2xl bg-mist" />
            {photo === p.main_photo && (
              <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-full bg-saffron px-2.5 py-1 text-xs font-medium text-ink">
                <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {t('main')}
              </span>
            )}
          </li>
        ))}
      </ul>

      <h2 className="mt-8 font-display text-xl text-ink">{t('details')}</h2>
      <dl className="mt-3 grid gap-x-6 rounded-3xl border border-mist bg-surface px-5 py-2 sm:grid-cols-2">
        {facts.map(([k, v]) => (
          <div key={k} className="border-b border-mist py-3 last:border-0 sm:[&:nth-last-child(2)]:border-0">
            <dt className="text-xs text-ink-soft">{k}</dt>
            <dd className="break-words text-ink">{k === t('email') ? <bdi dir="ltr">{v}</bdi> : v}</dd>
          </div>
        ))}
      </dl>
      {p.about && (
        <div className="mt-4 rounded-3xl border border-mist bg-surface px-5 py-4">
          <p className="text-xs text-ink-soft">{tp('about')}</p>
          <p dir="auto" className="mt-1 whitespace-pre-line text-start text-ink">{p.about}</p>
        </div>
      )}

      {marriage && <MarriageActions member={p.user_id} info={marriage} partners={partners} />}
      {p.review_status === 'in_review' && <ReviewActions id={p.user_id} />}
    </div>
  );
}
