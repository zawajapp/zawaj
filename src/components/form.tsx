import type { InputHTMLAttributes, SelectHTMLAttributes, ReactNode } from 'react';

const fieldClass =
  'mt-1.5 block w-full rounded-xl border border-mist bg-plaster/60 px-4 py-3 text-base text-ink placeholder:text-ink-soft/60 focus:border-ink focus:bg-surface focus:outline-none';

export function Field({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">{label}</span>
      <input className={fieldClass} {...props} />
      {hint && <span className="mt-1 block text-xs text-ink-soft">{hint}</span>}
    </label>
  );
}

export function Select({
  label,
  hint,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">{label}</span>
      <select className={fieldClass} {...props}>
        {children}
      </select>
      {hint && <span className="mt-1 block text-xs leading-relaxed text-ink-soft">{hint}</span>}
    </label>
  );
}

export function Submit({ children, pending }: { children: ReactNode; pending?: boolean }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-full bg-ink px-6 py-3.5 text-base font-medium text-plaster transition-[background-color,transform] hover:bg-[#0c2622] active:scale-[0.99] disabled:opacity-60"
    >
      {children}
    </button>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error'; children: ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={
        tone === 'error'
          ? 'rounded-xl bg-henna/10 px-4 py-3 text-sm text-henna'
          : 'rounded-xl bg-saffron/15 px-4 py-3 text-sm text-ink'
      }
    >
      {children}
    </p>
  );
}
