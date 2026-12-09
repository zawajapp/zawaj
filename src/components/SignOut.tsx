import { getLocale, getTranslations } from 'next-intl/server';
import { signOut } from '@/app/[locale]/(public)/actions';
import type { Locale } from '@/i18n/config';

export async function SignOut() {
  const t = await getTranslations('common');
  const locale = (await getLocale()) as Locale;
  return (
    <form action={signOut.bind(null, locale)} className="mt-6 text-center">
      <button type="submit" className="text-sm text-ink-soft underline underline-offset-4 hover:text-ink">
        {t('signOut')}
      </button>
    </form>
  );
}
