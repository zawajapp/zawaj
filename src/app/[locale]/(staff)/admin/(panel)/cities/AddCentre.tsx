'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';

/** "Add a centre" button that opens the form in a sheet. */
export function AddCentre({ label, cancel, children }: { label: string; cancel: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-plaster transition-colors hover:bg-[#0c2622]"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {label}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-end bg-ink/50 sm:place-items-center sm:p-4" role="dialog" aria-modal="true" aria-label={label}>
          <div className="sheet-in max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-surface p-6 sm:max-w-3xl sm:rounded-3xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-display text-2xl text-ink">{label}</h2>
              <button type="button" onClick={() => setOpen(false)} className="text-sm text-ink-soft underline underline-offset-4">
                {cancel}
              </button>
            </div>
            {children}
          </div>
        </div>
      )}
    </>
  );
}
