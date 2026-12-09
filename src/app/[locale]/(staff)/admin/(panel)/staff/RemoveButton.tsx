'use client';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { removeStaff } from '../manage-actions';

export function RemoveButton({ id }: { id: string }) {
  const t = useTranslations('admin.staff');
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col items-end gap-1">
      <button
        disabled={pending}
        onClick={() => confirm(t('removeConfirm')) && start(async () => {
          const r = await removeStaff(id);
          setError(r.error ? t(`errors.${r.error}`) : null);
        })}
        className="rounded-full border border-mist px-3.5 py-1.5 text-sm text-henna hover:border-henna disabled:opacity-50"
      >
        {t('remove')}
      </button>
      {error && <span role="alert" className="text-xs text-henna">{error}</span>}
    </span>
  );
}
