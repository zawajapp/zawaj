import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Doorway } from '@/components/Doorway';
import { Link } from '@/i18n/navigation';
import { LoginForm } from './LoginForm';
import { MarriageStats } from '@/components/MarriageStats';

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ blocked?: string; deleted?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { blocked, deleted } = await searchParams;
  const t = await getTranslations('auth');
  return (
    <Doorway title={t('loginTitle')} lead={t('loginLead')}>
      {deleted === '1' && (
        <p role="status" className="mb-6 rounded-2xl bg-surface px-4 py-3 text-sm text-ink">{t('accountDeleted')}</p>
      )}
      <LoginForm blocked={blocked === '1'} />
      <p className="mt-6 text-center text-sm text-ink-soft">
        {t('noAccount')}{' '}
        <Link href="/register" className="font-medium text-ink underline decoration-saffron decoration-2 underline-offset-4">
          {t('createAccount')}
        </Link>
      </p>
      <MarriageStats className="mt-6" />
    </Doorway>
  );
}
