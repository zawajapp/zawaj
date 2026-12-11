'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { SETTING_LIMITS, type SettingKey } from '@/lib/settings/limits';
import { saveSetting } from './actions';

/** One rule: its value, the unit and the allowed range; saved on its own. */
export function SettingRow({ name, value }: { name: SettingKey; value: number }) {
  const t = useTranslations('admin.settings');
  const { min, max } = SETTING_LIMITS[name];
  const [draft, setDraft] = useState(String(value));
  const [saved, setSaved] = useState(value);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const n = Number(draft);
  const valid = draft.trim() !== '' && Number.isInteger(n) && n >= min && n <= max;

  const save = () =>
    start(async () => {
      setMessage(null);
      const res = await saveSetting(name, n);
      if (res.ok) {
        setSaved(n);
        setMessage({ ok: true, text: t('saved') });
      } else setMessage({ ok: false, text: t(`errors.${res.error}`, { min, max }) });
    });

  return (
    <li className="px-5 py-4">
      <label htmlFor={`s-${name}`} className="font-medium text-ink">{t(`keys.${name}.label`)}</label>
      <p className="text-sm text-ink-soft">{t(`keys.${name}.hint`)}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          id={`s-${name}`}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={draft}
          onChange={(e) => { setDraft(e.target.value); setMessage(null); }}
          aria-invalid={!valid}
          aria-describedby={`r-${name}`}
          className="min-h-11 w-28 rounded-xl border border-mist bg-plaster/60 px-3 text-base tabular-nums text-ink focus:border-ink focus:outline-none aria-invalid:border-henna"
        />
        <span className="text-sm text-ink-soft">{t(`keys.${name}.unit`)}</span>
        <button type="button" onClick={save} disabled={pending || !valid || n === saved}
          className="min-h-11 rounded-full bg-ink px-5 text-sm font-medium text-plaster disabled:opacity-40">{t('save')}</button>
      </div>
      <p id={`r-${name}`} className="mt-1 text-xs text-ink-soft">{t('range', { min, max })}</p>
      {message && <p role={message.ok ? 'status' : 'alert'} className={`mt-1 text-sm ${message.ok ? 'text-ink' : 'text-henna'}`}>{message.text}</p>}
    </li>
  );
}
