import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { getStaffContext } from '@/lib/auth/staff';
import { createServerClient } from '@/lib/supabase/server';
import { DEFAULT_SETTINGS, SETTING_KEYS, type PublicSettings } from '@/lib/settings/limits';
import { SettingRow } from './SettingRow';

/** The owner changes the rules the team decides, within safe ranges. Only the Super Admin. */
export default async function SettingsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const ctx = await getStaffContext();
  if (ctx.role !== 'super_admin') notFound();
  const t = await getTranslations('admin.settings');
  const supabase = await createServerClient();
  const { data } = await supabase.rpc('public_settings');
  const values: PublicSettings = { ...DEFAULT_SETTINGS, ...((data as Partial<PublicSettings> | null) ?? {}) };
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl text-ink lg:text-4xl">{t('title')}</h1>
      <p className="mt-2 text-sm text-ink-soft">{t('lead')}</p>
      <ul className="mt-6 divide-y divide-mist overflow-hidden rounded-2xl border border-mist bg-surface">
        {SETTING_KEYS.map((k) => <SettingRow key={k} name={k} value={Number(values[k])} />)}
      </ul>
    </div>
  );
}
