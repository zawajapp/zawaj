import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { SearchX } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { ProtectedImage } from '@/components/ProtectedImage';
import { getMySex } from '@/lib/profile/my-sex';
import { otherSex, toneClass } from '@/lib/profile/tone';
import { cityName, type City } from '@/lib/auth/staff';
import { createServerClient } from '@/lib/supabase/server';
import { DiscoverFilters } from './DiscoverFilters';

type Card = { user_id: string; name: string; age: number; city_id: string; main_photo: string | null; reviewed_at: string; dating: boolean };
type Search = { min?: string; max?: string; city?: string; before?: string };

const toAge = (v?: string) => (v && /^\d{2}$/.test(v) ? Number(v) : null);

export default async function Discover({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('member.discover');
  const loc = await getLocale();
  const sp = await searchParams;
  const supabase = await createServerClient();
  const tone = toneClass(otherSex(await getMySex(supabase)));
  const { data: cities } = await supabase.from('cities').select('*').eq('active', true).order('name_fr');
  const { data, error } = await supabase.rpc('discover_members', {
    p_min_age: toAge(sp.min),
    p_max_age: toAge(sp.max),
    p_city: sp.city && /^[0-9a-f-]{36}$/i.test(sp.city) ? sp.city : null,
    p_before: sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null,
  });

  if (error) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl text-ink md:text-4xl">{t('title')}</h1>
        <p className="rounded-3xl border border-saffron/40 bg-saffron/10 p-6 leading-relaxed text-ink">{t('notVisible')}</p>
        <Link href="/app/profile" className="inline-flex min-h-12 items-center rounded-full bg-ink px-6 text-plaster">{t('goProfile')}</Link>
      </div>
    );
  }
  const cards = (data ?? []) as Card[];
  const cityList = (cities ?? []) as City[];
  const next = cards.length === 20 ? cards[cards.length - 1].reviewed_at : null;
  const nextQuery = new URLSearchParams({ ...(sp.min && { min: sp.min }), ...(sp.max && { max: sp.max }), ...(sp.city && { city: sp.city }), ...(next && { before: next }) });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl text-ink md:text-4xl">{t('title')}</h1>
        <p className="mt-1 text-sm text-ink-soft">{t('lead')}</p>
      </div>
      <DiscoverFilters
        cities={cityList.map((c) => ({ id: c.id, name: cityName(c, loc) }))}
        values={{ min: sp.min ?? '', max: sp.max ?? '', city: sp.city ?? '' }}
      />
      {cards.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-14 text-center text-ink-soft">
          <SearchX className="h-10 w-10 text-mist" aria-hidden="true" />
          <p className="text-ink">{t('empty')}</p>
          <p className="text-sm">{t('emptyHint')}</p>
        </div>
      ) : (
        <ul className={`grid grid-cols-2 gap-3 sm:grid-cols-3 ${tone}`}>
          {cards.map((c, i) => (
            <li key={c.user_id} className="card-in" style={{ '--i': i } as React.CSSProperties}>
              <Link href={`/app/members/${c.user_id}`} className="lift group block overflow-hidden rounded-2xl border border-mist bg-surface hover:border-(--tone)">
                {c.main_photo ? (
                  <div className="lift-img overflow-hidden"><ProtectedImage src={`/api/photo/${c.main_photo}`} alt="" className="aspect-[3/4] w-full bg-mist" /></div>
                ) : (
                  <div className="aspect-[3/4] w-full bg-mist" />
                )}
                <div className="h-1 bg-(--tone)" aria-hidden="true" />
                <div className="px-3 py-2.5">
                  <p className="truncate font-medium text-(--tone-ink)"><bdi>{c.name}</bdi></p>
                  {c.dating && <p className="mt-1 inline-block rounded-full bg-(--tone-soft) px-2 py-0.5 text-[0.7rem] font-medium text-(--tone-ink)">{t('dating')}</p>}
                  <p className="truncate text-xs text-ink-soft">
                    {t('years', { age: c.age })} · {cityName(cityList.find((x) => x.id === c.city_id), loc)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {next && (
        <div className="flex justify-center">
          <Link href={`/app/discover?${nextQuery.toString()}`} className="inline-flex min-h-12 items-center rounded-full border border-ink/25 px-6 text-ink hover:border-ink">
            {t('more')}
          </Link>
        </div>
      )}
    </div>
  );
}
