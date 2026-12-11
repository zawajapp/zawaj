import { getFormatter, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { getStaffContext } from '@/lib/auth/staff';
import { settingChange } from '@/lib/admin/audit-detail';

type Entry = { id: number; actor_id: string | null; action: string; target_id: string | null; details: unknown; created_at: string };

export default async function AuditPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await getStaffContext();
  if (ctx.role !== 'admin' && ctx.role !== 'super_admin') notFound();
  const t = await getTranslations('admin.audit');
  const ts = await getTranslations('admin.settings');
  const format = await getFormatter();
  const supabase = await createServerClient();
  const { data } = await supabase.from('audit_log').select('id, actor_id, action, target_id, details, created_at').order('created_at', { ascending: false }).limit(200);
  const entries = (data ?? []) as Entry[];
  const label = (a: string) => (t.has(`actions.${a}`) ? t(`actions.${a}` as 'actions.ban_account') : a);
  const short = (id: string | null) => (id ? id.slice(0, 8) : '—');

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-3xl text-ink lg:text-4xl">{t('title')}</h1>
      {entries.length === 0 ? (
        <p className="mt-16 text-center text-ink-soft">{t('empty')}</p>
      ) : (
        <ol className="mt-8 divide-y divide-mist rounded-3xl border border-mist bg-surface">
          {entries.map((e) => (
            <li key={e.id} className="grid gap-1 px-5 py-3.5 md:grid-cols-[12rem_1fr_auto] md:items-center">
              <time className="text-sm text-ink-soft">{format.dateTime(new Date(e.created_at), { dateStyle: 'medium', timeStyle: 'short' })}</time>
              <span className="text-ink">
                {label(e.action)}
                {(() => {
                  const c = settingChange(e.action, e.details);
                  return c ? <span className="block text-sm text-ink-soft">{ts(`keys.${c.key}.label`)} : {c.from ?? '—'} → {c.to} {ts(`keys.${c.key}.unit`)}</span> : null;
                })()}
              </span>
              <span dir="ltr" className="font-mono text-xs text-ink-soft">{short(e.actor_id)} → {short(e.target_id)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
