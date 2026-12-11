'use client';
import { createContext, useContext } from 'react';

const Label = createContext<string | null>(null);

/** Gives every photo below it the viewer's name and code, printed on the picture so it shows in any screenshot. */
export function WatermarkProvider({ label, children }: { label: string; children: React.ReactNode }) {
  return <Label.Provider value={label}>{children}</Label.Provider>;
}

export const useWatermarkLabel = () => useContext(Label);

/**
 * The viewer's label in two opposite corners only, so the face and the middle of the photo stay clean.
 * Hidden on small thumbnails, where it would cover too much.
 */
export function WatermarkOverlay({ label }: { label: string }) {
  const tag = 'absolute hidden max-w-[70%] truncate rounded-full bg-black/25 px-2 py-0.5 text-[0.65rem] font-medium text-white/85 @[10rem]:block';
  return (
    <div className="@container pointer-events-none absolute inset-0" aria-hidden="true">
      <p dir="auto" className={`${tag} end-2 top-2`}>{label}</p>
      <p dir="auto" className={`${tag} bottom-2 start-2`}>{label}</p>
    </div>
  );
}
