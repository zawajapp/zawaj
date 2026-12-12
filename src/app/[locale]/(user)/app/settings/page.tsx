import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { LangSwitch } from '@/components/LangSwitch';
import { signOut } from '@/app/[locale]/(public)/actions';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { DeleteAccount } from './DeleteAccount';

export default async function Settings({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('member.settings');
  const loc = (await getLocale()) as Locale;
  const legal = await getTranslations('legal');
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl text-ink md:text-4xl">{t('title')}</h1>
      <section className="rounded-3xl border border-mist bg-surface p-6">
        <h2 className="text-sm font-medium text-ink-soft">{t('language')}</h2>
        <div className="mt-3"><LangSwitch /></div>
      </section>
      <section className="rounded-3xl border border-mist bg-surface p-6">
        <h2 className="text-sm font-medium text-ink-soft">{t('account')}</h2>
        <form action={signOut.bind(null, loc)} className="mt-3">
          <button type="submit" className="min-h-11 rounded-full border border-mist px-5 text-sm text-henna hover:border-henna">
            {t('signOut')}
          </button>
        </form>
      </section>
      <section className="rounded-3xl border border-mist bg-surface p-6">
        <h2 className="text-sm font-medium text-ink-soft">{legal('section')}</h2>
        <div className="mt-2 flex flex-wrap gap-x-6">
          <Link href="/privacy" className="inline-flex min-h-11 items-center text-ink underline decoration-saffron decoration-2 underline-offset-4">{legal('privacyLink')}</Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center text-ink underline decoration-saffron decoration-2 underline-offset-4">{legal('termsLink')}</Link>
        </div>
      </section>
      <section className="rounded-3xl border border-henna/25 bg-surface p-6">
        <h2 className="text-sm font-medium text-henna">{t('delete.section')}</h2>
        <p className="mt-1 text-sm text-ink-soft">{t('delete.lead')}</p>
        <div className="mt-3"><DeleteAccount /></div>
      </section>
    </div>
  );
}
