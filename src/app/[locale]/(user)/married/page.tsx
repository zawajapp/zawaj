import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Doorway } from '@/components/Doorway';
import { SignOut } from '@/components/SignOut';

export const dynamic = 'force-dynamic';

/** Married members only see this: their account is switched off, not deleted. */
export default async function MarriedPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('member.married');
  return (
    <Doorway title={t('title')} lead={t('body')}>
      <p className="text-sm leading-relaxed text-ink-soft">{t('note')}</p>
      <SignOut />
    </Doorway>
  );
}
