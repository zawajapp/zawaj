import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import { cityName, getStaffContext } from '@/lib/auth/staff';
import { createServerClient } from '@/lib/supabase/server';
import { CloseReport } from './CloseReport';

type Report = {
  id: string; reported_id: string | null; reported_first: string | null; reported_last: string | null; reported_city: string | null;
  reason: string; note: string | null; snapshot: { at: string; from: 'reporter' | 'reported'; body: string }[];
  status: 'open' | 'closed'; created_at: string; closed_note: string | null;
};

export default async function Reports({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ status?: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await getStaffContext();
  if (!ctx.permissions.has('view_reports')) notFound();
  const t = await getTranslations('admin.reports');
  const tr = await getTranslations('member.report');
  const loc = await getLocale();
  const status = (await searchParams).status === 'closed' ? 'closed' : 'open';
  const supabase = await createServerClient();
  const { data } = await supabase.rpc('staff_list_reports', { p_status: status });
  const rows = (data ?? []) as Report[];
  const fmt = new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl text-ink lg:text-4xl">{t('title')}</h1>
      <p className="mt-2 text-sm text-ink-soft">{t('lead')}</p>
      <nav className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-ink/5 p-1 sm:w-72">
        {(['open', 'closed'] as const).map((s) => (
          <Link key={s} href={`/admin/reports?status=${s}`} aria-current={status === s ? 'page' : undefined}
            className="flex min-h-11 items-center justify-center rounded-xl text-sm text-ink-soft aria-[current]:bg-surface aria-[current]:font-medium aria-[current]:text-ink aria-[current]:shadow-sm">
            {t(s)}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <p className="mt-12 text-center text-ink-soft">{t('empty')}</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {rows.map((r) => (
            <li key={r.id} className="overflow-hidden rounded-3xl border border-mist bg-surface">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-mist px-5 py-4">
                <div className="min-w-0">
                  <p className="font-medium text-ink">{r.reported_id ? <bdi>{r.reported_first} {r.reported_last}</bdi> : t('deleted')}</p>
                  <p className="text-sm text-ink-soft">{cityName(ctx.cities.find((c) => c.id === r.reported_city), loc)} · {fmt.format(new Date(r.created_at))}</p>
                </div>
                <span className="rounded-full bg-henna/10 px-3 py-1 text-xs font-medium text-henna">{tr(`reasons.${r.reason as 'other'}`)}</span>
              </div>
              <div className="space-y-4 px-5 py-4">
                {r.note && (
                  <div>
                    <p className="text-xs text-ink-soft">{t('note')}</p>
                    <p dir="auto" className="mt-1 whitespace-pre-line text-start text-ink">{r.note}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-ink-soft">{t('messages')}</p>
                  {r.snapshot.length === 0 ? (
                    <p className="mt-1 text-sm text-ink-soft">{t('noMessages')}</p>
                  ) : (
                    <ol className="mt-2 space-y-2">
                      {r.snapshot.map((m, i) => (
                        <li key={i} className={`rounded-2xl px-4 py-2 ${m.from === 'reported' ? 'bg-henna/5' : 'bg-plaster/70'}`}>
                          <p className="text-[0.7rem] text-ink-soft">{m.from === 'reported' ? t('fromReported') : t('fromReporter')} · {fmt.format(new Date(m.at))}</p>
                          <p dir="auto" className="whitespace-pre-line text-start text-ink">{m.body}</p>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
                {r.closed_note && (
                  <div>
                    <p className="text-xs text-ink-soft">{t('closedNote')}</p>
                    <p dir="auto" className="mt-1 text-start text-ink">{r.closed_note}</p>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-2 border-t border-mist px-5 py-3">
                {r.reported_id && (
                <Link href={`/admin?status=all&q=${encodeURIComponent(r.reported_first ?? '')}`} className="inline-flex min-h-11 items-center rounded-full border border-ink/25 px-4 text-sm text-ink">{t('member')}</Link>
                )}
                {r.status === 'open' && <CloseReport id={r.id} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
