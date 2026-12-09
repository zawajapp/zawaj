import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Doorway } from '@/components/Doorway';
import { NewPasswordForm } from './NewPasswordForm';

export default async function NewPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('newPassword');
  return (
    <Doorway title={t('title')}>
      <NewPasswordForm />
    </Doorway>
  );
}
