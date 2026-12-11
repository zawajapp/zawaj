import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Doorway } from '@/components/Doorway';
import { SignOut } from '@/components/SignOut';
import { createServerClient } from '@/lib/supabase/server';
import { CodeForm } from './CodeForm';

export const dynamic = 'force-dynamic';

export default async function ActivatePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('activate');
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: account } = user
    ? await supabase.from('accounts').select('city_id').eq('id', user.id).maybeSingle()
    : { data: null };
  const { data: city } = account?.city_id
    ? await supabase.from('cities').select(`name_${locale}, center_info_${locale}`).eq('id', account.city_id).maybeSingle()
    : { data: null };
  const cityRow = city as Record<string, string> | null;
  const centerName = cityRow?.[`name_${locale}`];
  const centerInfo = cityRow?.[`center_info_${locale}`];
  const ta = await getTranslations('auth');

  return (
    <Doorway title={t('title')} lead={t('lead')}>
      {centerName && (
        <div className="mb-7 rounded-2xl border border-mist px-5 py-4">
          <p className="text-sm text-ink-soft">{t('centerTitle')}</p>
          <p className="mt-0.5 font-display text-lg text-ink">{ta('cityOption', { city: centerName })}</p>
          {centerInfo && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{centerInfo}</p>}
        </div>
      )}
      <CodeForm />
      <p className="mt-7 border-t border-mist pt-5 text-xs leading-relaxed text-ink-soft">{t('confidential')}</p>
      <SignOut />
    </Doorway>
  );
}
