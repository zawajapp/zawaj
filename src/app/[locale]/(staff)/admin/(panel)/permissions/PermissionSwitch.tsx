'use client';
import { useOptimistic, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { setPermission } from '../manage-actions';

export function PermissionSwitch({ role, permission, enabled, label }: { role: 'coadmin' | 'admin'; permission: string; enabled: boolean; label: string }) {
  const t = useTranslations('admin.permissions');
  const [on, setOn] = useOptimistic(enabled);
  const [pending, start] = useTransition();
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={pending}
      onClick={() => start(async () => { setOn(!on); await setPermission(role, permission, !on); })}
      className="group inline-flex items-center gap-2 text-sm text-ink"
    >
      <span className="relative h-7 w-12 rounded-full bg-mist transition-colors group-aria-checked:bg-ink">
        <span className="absolute top-1 h-5 w-5 rounded-full bg-surface shadow transition-[inset-inline-start] [inset-inline-start:0.25rem] group-aria-checked:[inset-inline-start:1.5rem]" />
      </span>
      <span className="w-8 text-start">{on ? t('on') : t('off')}</span>
    </button>
  );
}
