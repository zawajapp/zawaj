import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { ProtectedImage } from '@/components/ProtectedImage';
import { getMySex } from '@/lib/profile/my-sex';
import { otherSex, toneClass } from '@/lib/profile/tone';
import { cityName, type City } from '@/lib/auth/staff';
import { createServerClient } from '@/lib/supabase/server';
import { RequestActions } from './RequestActions';

type Row = {
  id: string; direction: 'sent' | 'received'; status: 'pending' | 'accepted' | 'declined' | 'ended'; message: string | null; created_at: string;
  other_id: string; other_name: string | null; other_age: number | null; other_city: string | null; other_main_photo: string | null; other_visible: boolean;
};
type Tab = 'received' | 'sent' | 'mutual';

export default async function Requests({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('member.requests');
  const td = await getTranslations('member.discover');
  const loc = await getLocale();
  const { tab: rawTab } = await searchParams;
  const tab: Tab = rawTab === 'sent' || rawTab === 'mutual' ? rawTab : 'received';
  const supabase = await createServerClient();
  const tone = toneClass(otherSex(await getMySex(supabase)));
  const [{ data, error }, { data: cities }] = await Promise.all([
    supabase.rpc('my_intros'),
    supabase.from('cities').select('*'),
  ]);
  if (error) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl text-ink md:text-4xl">{t('title')}</h1>
        <p className="rounded-3xl border border-saffron/40 bg-saffron/10 p-6 text-ink">{td('notVisible')}</p>
      </div>
    );
  }
  const all = (data ?? []) as Row[];
  const lists: Record<Tab, Row[]> = {
    received: all.filter((r) => r.direction === 'received' && r.status === 'pending'),
    sent: all.filter((r) => r.direction === 'sent' && r.status !== 'accepted'),
    mutual: all.filter((r) => r.status === 'accepted'),
  };
  const rows = lists[tab];
  const city = (id: string) => cityName((cities as City[] | null)?.find((c) => c.id === id), loc);
  const fmt = new Intl.DateTimeFormat(loc, { dateStyle: 'medium' });

  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl text-ink md:text-4xl">{t('title')}</h1>
      <nav className="grid grid-cols-3 gap-1 rounded-2xl bg-ink/5 p-1">
        {(['received', 'sent', 'mutual'] as const).map((k) => (
          <Link
            key={k}
            href={`/app/requests?tab=${k}`}
            aria-current={tab === k ? 'page' : undefined}
            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-center text-[0.8rem] leading-tight text-ink-soft aria-[current]:bg-surface aria-[current]:font-medium aria-[current]:text-ink aria-[current]:shadow-sm sm:text-sm"
          >
            {t(k)}
            {lists[k].length > 0 && (
              <span className={`rounded-full px-1.5 text-[0.7rem] ${k === 'received' ? 'bg-henna text-white' : 'bg-mist text-ink'}`}>{lists[k].length}</span>
            )}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="py-12 text-center text-ink-soft">{t(tab === 'received' ? 'emptyReceived' : tab === 'sent' ? 'emptySent' : 'emptyMutual')}</p>
      ) : (
        <ul className={`space-y-3 ${tone}`}>
          {rows.map((r, i) => (
            <li key={r.id} className="card-in overflow-hidden rounded-3xl border border-mist border-s-4 border-s-(--tone) bg-surface" style={{ '--i': i } as React.CSSProperties}>
              <div className="flex gap-4 p-4">
                {r.other_visible && r.other_main_photo ? (
                  <ProtectedImage src={`/api/photo/${r.other_main_photo}`} alt="" className="h-24 w-20 shrink-0 rounded-xl bg-mist" />
                ) : (
                  <div className="h-24 w-20 shrink-0 rounded-xl bg-mist" />
                )}
                <div className="min-w-0 flex-1">
                  {r.other_visible ? (
                    <>
                      <p className="truncate font-medium text-(--tone-ink)"><bdi>{r.other_name}</bdi></p>
                      <p className="truncate text-sm text-ink-soft">{td('years', { age: r.other_age ?? 0 })} · {city(r.other_city ?? '')}</p>
                    </>
                  ) : (
                    <p className="font-medium text-ink-soft">{t('unavailable')}</p>
                  )}
                  <p className="mt-1 text-xs text-ink-soft">
                    {fmt.format(new Date(r.created_at))}
                    {tab === 'sent' && <> · {t(`status.${r.status}`)}</>}
                  </p>
                </div>
              </div>
              {r.message && (
                <p dir="auto" className="mx-4 mb-4 whitespace-pre-line rounded-2xl bg-plaster/70 px-4 py-3 text-start text-[0.95rem] leading-relaxed text-ink">{r.message}</p>
              )}
              <div className="flex flex-wrap gap-2 border-t border-mist px-4 py-3">
                {r.other_visible && (
                  <Link href={`/app/members/${r.other_id}`} className="inline-flex min-h-11 items-center rounded-full border border-ink/25 px-4 text-sm text-ink hover:border-ink">
                    {t('view')}
                  </Link>
                )}
                <RequestActions
                  id={r.id}
                  mode={tab === 'received' ? (r.other_visible ? 'answer' : 'none') : tab === 'sent' && r.status === 'pending' ? 'withdraw' : 'none'}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
