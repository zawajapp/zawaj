'use client';
import { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { ProtectedImage } from '@/components/ProtectedImage';

/**
 * The big photo on top. With mutual interest, the whole album is listed under it as a grid,
 * so it's obvious there are more photos; tapping one shows it large.
 */
export function MemberPhotos({ photos, albumLabel, albumNotice }: { photos: string[]; albumLabel: string | null; albumNotice: string }) {
  const [current, setCurrent] = useState(photos[0]);
  if (!current) return null;
  return (
    <div>
      <ProtectedImage key={current} src={`/api/photo/${current}`} alt="" className="aspect-[4/5] w-full bg-mist" />
      {albumLabel && (
        <div className="border-b border-mist px-4 pb-4 pt-3">
          <p className="text-sm font-medium text-ink">{albumLabel}</p>
          <p className="mt-1 flex items-start gap-1.5 text-xs text-ink-soft">
            <ShieldAlert className="mt-px h-3.5 w-3.5 shrink-0 text-henna" aria-hidden="true" />
            {albumNotice}
          </p>
          <ul className="mt-2 grid grid-cols-4 gap-2">
            {photos.map((p, i) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => setCurrent(p)}
                  aria-label={`${i + 1} / ${photos.length}`}
                  aria-pressed={p === current}
                  className="block w-full overflow-hidden rounded-xl ring-offset-2 ring-offset-surface aria-pressed:ring-2 aria-pressed:ring-saffron"
                >
                  <ProtectedImage src={`/api/photo/${p}`} alt="" className="aspect-square w-full bg-mist" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
