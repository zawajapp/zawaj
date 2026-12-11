import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Doorway } from '@/components/Doorway';
import { SignOut } from '@/components/SignOut';
import { DeleteAccount } from '../app/settings/DeleteAccount';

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
      {/* Anyone can leave and erase everything, married or not. */}
      <div className="mt-8 border-t border-mist pt-5">
        <p className="mb-3 text-xs leading-relaxed text-ink-soft">{t('deleteLead')}</p>
        <DeleteAccount />
      </div>
    </Doorway>
  );
}
