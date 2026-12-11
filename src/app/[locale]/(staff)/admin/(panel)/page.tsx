import { getFormatter, getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getStaffContext, cityName } from '@/lib/auth/staff';
import { Search } from 'lucide-react';
import { UserActions } from './UserActions';

const FILTERS = ['all', 'pending', 'active', 'deactivated', 'married'] as const;
type Filter = (typeof FILTERS)[number];

export default async function UsersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const sp = await searchParams;
  const filter: Filter = FILTERS.includes(sp.status as Filter) ? (sp.status as Filter) : 'pending';
  const q = sp.q?.trim() || null;

  const t = await getTranslations('admin.users');
  const format = await getFormatter();
  const ctx = await getStaffContext();
  const supabase = await createServerClient();
  const { data: rows } = await supabase.rpc('staff_list_accounts', { p_status: filter === 'all' ? null : filter, p_search: q });
  type Row = { id: string; email: string; first_name?: string | null; last_name?: string | null; profile_status?: string | null; city_id: string; status: 'pending' | 'active' | 'deactivated' | 'married'; created_at: string };
  let users = (rows ?? []) as Row[];
  // Someone at the centre who signed up with the wrong city: an exact email finds their waiting account anywhere.
  let elsewhere = false;
  if (users.length === 0 && q?.includes('@') && ctx.role === 'coadmin' && ctx.permissions.has('generate_codes')) {
    const { data: found } = await supabase.rpc('staff_find_pending_by_email', { p_email: q });
    users = (found ?? []) as Row[];
    elsewhere = users.length > 0;
  }
  const loc = await getLocale();

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-3xl text-ink lg:text-4xl">{t('title')}</h1>
      <p className="mt-2 max-w-2xl text-sm text-ink-soft">{t('lead')}</p>

      <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <nav className="grid grid-cols-4 gap-1 rounded-2xl bg-ink/5 p-1 md:w-auto md:min-w-[26rem]">
          {FILTERS.map((f) => (
            <Link
              key={f}
              href={{ pathname: '/admin', query: { status: f, ...(q ? { q } : {}) } }}
              aria-current={f === filter ? 'true' : undefined}
              className="flex min-h-11 items-center justify-center rounded-xl px-1 text-center text-[0.8rem] leading-tight text-ink-soft transition-colors hover:text-ink aria-[current]:bg-surface aria-[current]:font-medium aria-[current]:text-ink aria-[current]:shadow-sm sm:text-sm"
            >
              {t(`filters.${f}`)}
            </Link>
          ))}
        </nav>
        <form className="relative md:w-72" action="" role="search">
          <input type="hidden" name="status" value={filter} />
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
          <input
            name="q"
            type="search"
            inputMode="email"
            defaultValue={q ?? ''}
            placeholder={t('search')}
            aria-label={t('search')}
            className="h-11 w-full rounded-full border border-mist bg-surface ps-10 pe-4 text-base text-ink placeholder:text-ink-soft/70 focus:border-ink focus:outline-none md:text-sm"
          />
        </form>
      </div>

      {elsewhere && <p className="mt-6 rounded-xl bg-saffron/15 px-4 py-3 text-sm text-ink">{t('foundElsewhere')}</p>}
      {users.length === 0 ? (
        <p className="mt-16 text-center text-ink-soft">{t('empty')}</p>
      ) : (
        <ul className="mt-6 divide-y divide-mist rounded-3xl border border-mist bg-surface">
          {users.map((u) => (
            <li key={u.id} className="grid gap-3 px-5 py-4 md:grid-cols-[1fr_9rem_8rem_auto] md:items-center">
              <div className="min-w-0">
                {u.first_name && (
                  <p className="truncate text-[0.95rem] font-medium text-ink">{u.first_name} {u.last_name}</p>
                )}
                <p dir="ltr" className={`truncate text-start ${u.first_name ? 'text-sm text-ink-soft' : 'text-[0.95rem] text-ink'}`}>{u.email}</p>
                <p className="text-xs text-ink-soft">
                  {t('cols.since')} {format.dateTime(new Date(u.created_at), { dateStyle: 'medium' })}
                </p>
              </div>
              <p className="text-sm text-ink-soft">{cityName(ctx.cities.find((c) => c.id === u.city_id), loc)}</p>
              <p>
                <span
                  className={
                    u.status === 'pending'
                      ? 'rounded-full bg-saffron/20 px-3 py-1 text-xs text-ink'
                      : u.status === 'active'
                        ? 'rounded-full bg-ink/10 px-3 py-1 text-xs text-ink'
                        : u.status === 'married'
                          ? 'rounded-full bg-saffron/30 px-3 py-1 text-xs text-ink'
                        : 'rounded-full bg-henna/10 px-3 py-1 text-xs text-henna'
                  }
                >
                  {t(`status.${u.status}`)}
                </span>
                {u.profile_status && (
                  <span className={`ms-1.5 rounded-full px-3 py-1 text-xs ${u.profile_status === 'in_review' ? 'bg-saffron text-ink' : 'bg-mist/70 text-ink'}`}>
                    {t(`profileStatus.${u.profile_status as 'draft'}`)}
                  </span>
                )}
              </p>
              <UserActions
                id={u.id}
                status={u.status}
                canGenerate={ctx.permissions.has('generate_codes')}
                canToggle={ctx.permissions.has('toggle_users')}
                firstName={u.first_name ?? undefined}
                lastName={u.last_name ?? undefined}
                extra={
                  u.profile_status && ctx.permissions.has('review_photos') ? (
                    <Link
                  href={`/admin/review/${u.id}`}
                  className={`inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-medium ${u.profile_status === 'in_review' ? 'bg-ink text-plaster' : 'border border-ink/25 text-ink hover:border-ink'}`}
                >
                  {t(u.profile_status === 'in_review' ? 'checkProfile' : 'viewProfile')}
                </Link>
                  ) : null
                }
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
