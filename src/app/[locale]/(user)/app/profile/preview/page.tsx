import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowLeft } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { ProtectedImage } from '@/components/ProtectedImage';
import { createServerClient } from '@/lib/supabase/server';
import { ageFrom } from '@/lib/profile/schema';
import { loadMe } from '@/lib/profile/load';
import { cityName, type City } from '@/lib/auth/staff';

/** How other members will see this profile: main photo, name, age, centre and the shared details. */
export default async function Preview({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('member.profile');
  const me = await loadMe();
  const p = me?.profile;
  if (!me || !p) return null;
  const supabase = await createServerClient();
  const { data: city } = me.cityId ? await supabase.from('cities').select('*').eq('id', me.cityId).maybeSingle() : { data: null };
  const main = me.photos.find((x) => x.is_main) ?? me.photos[0];
  const rows: [string, string | null][] = [
    [t('maritalPast'), p.marital_past && t(`maritalOptions.${p.marital_past}`)],
    [t('childrenCount'), p.children_count === null ? null : String(p.children_count)],
    [t('wantsChildren'), p.wants_children && t(`yesNoMaybe.${p.wants_children}`)],
    [t('practice'), p.practice && t(`practiceOptions.${p.practice}`)],
    [t('willingToMove'), p.willing_to_move && t(`yesNoMaybe.${p.willing_to_move}`)],
    [t('job'), p.job],
  ];

  return (
    <div className="space-y-5">
      <Link href="/app/profile" className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-soft hover:text-ink">
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        {t('title')}
      </Link>
      <p className="text-sm text-ink-soft">{t('preview')}</p>
      <article className="overflow-hidden rounded-3xl border border-mist bg-surface">
        {main && <ProtectedImage own src={`/api/photo/${main.id}`} alt="" className="aspect-[4/5] w-full bg-mist" />}
        <div className="space-y-4 p-6">
          <div>
            <h1 className="font-display text-3xl text-ink">
              <bdi>{p.show_real_name ? `${me.firstName} ${me.lastName}` : p.display_name}</bdi>
              <span className="ms-2 font-sans text-xl font-normal text-ink-soft"><bdi>{t('years', { age: ageFrom(p.birth_date) })}</bdi></span>
            </h1>
            {city && <p className="mt-1 text-ink-soft">{cityName(city as City, locale)}</p>}
          </div>
          {p.about && <p dir="auto" className="whitespace-pre-line text-start leading-relaxed text-ink">{p.about}</p>}
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            {rows.filter(([, v]) => v).map(([k, v]) => (
              <div key={k} className="border-t border-mist pt-3">
                <dt className="text-xs text-ink-soft">{k}</dt>
                <dd className="text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </article>
    </div>
  );
}
