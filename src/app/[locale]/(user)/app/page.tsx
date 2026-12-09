import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Doorway } from '@/components/Doorway';
import { SignOut } from '@/components/SignOut';

export default async function AppHome({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('home');
  return (
    <Doorway title={t('title')} lead={t('body')}>
      <SignOut />
    </Doorway>
  );
}
