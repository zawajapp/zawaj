import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Doorway } from '@/components/Doorway';
import { SignOut } from '@/components/SignOut';
import { MfaForm } from './MfaForm';

export default async function MfaPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('mfa');
  return (
    <Doorway title={t('title')}>
      <MfaForm />
      <SignOut />
    </Doorway>
  );
}
