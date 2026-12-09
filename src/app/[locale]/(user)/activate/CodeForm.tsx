'use client';
import { useActionState, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { redeemCode, type RedeemState } from '../actions';
import { Notice, Submit } from '@/components/form';
import type { Locale } from '@/i18n/config';

/** Keeps what was typed in the XXXX-XXXX shape the centre hands out. */
function formatCode(raw: string) {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export function CodeForm() {
  const t = useTranslations('activate');
  const locale = useLocale() as Locale;
  const [code, setCode] = useState('');
  const [state, action, pending] = useActionState<RedeemState, FormData>(redeemCode.bind(null, locale), {});
  return (
    <form action={action} className="space-y-5">
      {state.error && <Notice tone="error">{t(state.error)}</Notice>}
      <label className="block">
        <span className="text-sm font-medium text-ink">{t('code')}</span>
        <input
          name="code"
          value={code}
          onChange={(e) => setCode(formatCode(e.target.value))}
          placeholder={t('codePlaceholder')}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          dir="ltr"
          required
          className="mt-1.5 block w-full rounded-xl border-2 border-dashed border-saffron bg-plaster/60 px-4 py-4 text-center font-display text-3xl tracking-[0.18em] text-ink placeholder:text-mist focus:border-solid focus:bg-surface focus:outline-none"
        />
      </label>
      <Submit pending={pending}>{t('submit')}</Submit>
    </form>
  );
}
