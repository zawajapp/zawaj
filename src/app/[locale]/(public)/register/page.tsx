import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Doorway } from '@/components/Doorway';
import { Link } from '@/i18n/navigation';
import { createServerClient } from '@/lib/supabase/server';
import { RegisterForm } from './RegisterForm';

export const dynamic = 'force-dynamic';

export default async function RegisterPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('auth');
  const supabase = await createServerClient();
  const nameCol = `name_${locale}` as 'name_fr';
  const { data } = await supabase.from('cities').select(`id, ${nameCol}`).eq('active', true).order(nameCol);
  const cities = (data ?? []).map((c: Record<string, string>) => ({ id: c.id, name: c[nameCol] }));
  return (
    <Doorway title={t('registerTitle')} lead={t('registerLead')}>
      <RegisterForm cities={cities} />
      <p className="mt-6 text-center text-sm text-ink-soft">
        {t('haveAccount')}{' '}
        <Link href="/login" className="font-medium text-ink underline decoration-saffron decoration-2 underline-offset-4">
          {t('goLogin')}
        </Link>
      </p>
    </Doorway>
  );
}
