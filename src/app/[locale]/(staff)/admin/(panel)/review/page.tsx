import { getFormatter, getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { ChevronRight, Inbox } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cityName, getStaffContext } from '@/lib/auth/staff';
import { createServerClient } from '@/lib/supabase/server';

type Row = { user_id: string; display_name: string; first_name: string | null; last_name: string | null; city_id: string | null; submitted_at: string | null };

export default async function ReviewQueue({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ done?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await getStaffContext();
  if (!ctx.permissions.has('review_photos')) notFound();
  const t = await getTranslations('admin.review');
  const format = await getFormatter();
  const loc = await getLocale();
  const { done } = await searchParams;
  const supabase = await createServerClient();
  const { data } = await supabase.rpc('staff_review_queue');
  const rows = (data ?? []) as Row[];

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl text-ink lg:text-4xl">{t('title')}</h1>
      <p className="mt-2 text-sm text-ink-soft">{t('lead')}</p>
      {(done === 'approved' || done === 'returned') && (
        <p role="status" className="mt-5 rounded-xl bg-saffron/15 px-4 py-3 text-sm text-ink">{t(done)}</p>
      )}
      {rows.length === 0 ? (
        <div className="mt-12 flex flex-col items-center gap-3 text-ink-soft">
          <Inbox className="h-10 w-10 text-mist" aria-hidden="true" />
          <p>{t('empty')}</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {rows.map((r) => (
            <li key={r.user_id}>
              <Link href={`/admin/review/${r.user_id}`} className="flex min-h-16 items-center gap-4 rounded-2xl border border-mist bg-surface px-5 py-4 transition-colors hover:border-ink/40">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink"><bdi>{r.first_name} {r.last_name}</bdi></span>
                  <span className="block truncate text-sm text-ink-soft">
                    « <bdi>{r.display_name}</bdi> » · {cityName(ctx.cities.find((c) => c.id === r.city_id), loc)}
                  </span>
                  {r.submitted_at && (
                    <span className="block text-xs text-ink-soft">{t('waiting', { when: format.relativeTime(new Date(r.submitted_at)) })}</span>
                  )}
                </span>
                <span className="hidden text-sm text-ink sm:block">{t('open')}</span>
                <ChevronRight className="h-5 w-5 shrink-0 text-ink-soft rtl:rotate-180" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
