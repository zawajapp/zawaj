import { getFormatter, getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getStaffContext, cityName } from '@/lib/auth/staff';
import { UserActions } from './UserActions';

const FILTERS = ['all', 'pending', 'active', 'deactivated'] as const;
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
  type Row = { id: string; email: string; city_id: string; status: 'pending' | 'active' | 'deactivated'; created_at: string };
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
      <h1 className="mt-4 font-display text-4xl text-ink">{t('title')}</h1>

      <div className="mt-8 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <nav className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <Link
              key={f}
              href={{ pathname: '/admin', query: { status: f, ...(q ? { q } : {}) } }}
              aria-current={f === filter ? 'true' : undefined}
              className="rounded-full border border-mist px-4 py-1.5 text-sm text-ink-soft aria-[current]:border-ink aria-[current]:bg-ink aria-[current]:text-plaster"
            >
              {t(`filters.${f}`)}
            </Link>
          ))}
        </nav>
        <form className="flex gap-2" action="">
          <input type="hidden" name="status" value={filter} />
          <input
            name="q"
            defaultValue={q ?? ''}
            placeholder={t('search')}
            dir="ltr"
            className="w-full rounded-full border border-mist bg-surface px-4 py-2 text-sm md:w-64"
          />
          <button className="rounded-full bg-ink px-4 py-2 text-sm text-plaster">{t('searchSubmit')}</button>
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
                <p dir="ltr" className="truncate text-start text-[0.95rem] text-ink">{u.email}</p>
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
                        : 'rounded-full bg-henna/10 px-3 py-1 text-xs text-henna'
                  }
                >
                  {t(`status.${u.status}`)}
                </span>
              </p>
              <UserActions
                id={u.id}
                status={u.status}
                canGenerate={ctx.permissions.has('generate_codes')}
                canToggle={ctx.permissions.has('toggle_users')}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
