'use client';
import { useOptimistic, useTransition } from 'react';
import { setPermission } from '../manage-actions';

/** One role's on/off switch for one permission. The visible role name is the label. */
export function PermissionSwitch({ role, roleLabel, permission, enabled, label }: {
  role: 'coadmin' | 'admin';
  roleLabel: string;
  permission: string;
  enabled: boolean;
  label: string;
}) {
  const [on, setOn] = useOptimistic(enabled);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={pending}
      onClick={() => start(async () => { setOn(!on); await setPermission(role, permission, !on); })}
      className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-xl bg-plaster/70 px-3 text-sm text-ink transition-colors hover:bg-plaster disabled:opacity-70 md:w-auto md:bg-transparent md:px-0 md:hover:bg-transparent"
    >
      <span className="md:sr-only">{roleLabel}</span>
      <span className="flex h-7 w-12 shrink-0 items-center justify-start rounded-full bg-mist p-1 transition-colors group-aria-checked:justify-end group-aria-checked:bg-ink">
        <span className="h-5 w-5 rounded-full bg-surface shadow" />
      </span>
    </button>
  );
}
