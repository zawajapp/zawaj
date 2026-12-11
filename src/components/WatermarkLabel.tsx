'use client';
import { createContext, useContext } from 'react';

const Label = createContext<string | null>(null);

/** Gives every photo below it the viewer's name and code, printed over the picture so it shows in any screenshot. */
export function WatermarkProvider({ label, children }: { label: string; children: React.ReactNode }) {
  return <Label.Provider value={label}>{children}</Label.Provider>;
}

export const useWatermarkLabel = () => useContext(Label);

/** The viewer's label repeated diagonally over the whole photo, faint enough not to spoil it. */
export function WatermarkOverlay({ label }: { label: string }) {
  const rows = Array.from({ length: 14 });
  return (
    <div className="@container pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute -inset-1/2 flex -rotate-30 flex-col justify-center gap-[clamp(0.6rem,4cqw,2.2rem)]">
        {rows.map((_, i) => (
          <p
            key={i}
            dir="auto"
            className={`whitespace-nowrap text-[clamp(0.45rem,2.6cqw,0.95rem)] font-medium tracking-wide text-white/45 [text-shadow:0_0_2px_rgba(0,0,0,0.45)] ${i % 2 ? 'translate-x-[8%]' : ''}`}
          >
            {Array.from({ length: 6 }, () => label).join('     ')}
          </p>
        ))}
      </div>
    </div>
  );
}
