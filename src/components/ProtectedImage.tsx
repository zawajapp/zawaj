'use client';
import { useEffect, useState } from 'react';
import { WatermarkOverlay, useWatermarkLabel } from './WatermarkLabel';

/**
 * Shows a member photo without the usual ways to save it: no right-click menu, no dragging,
 * no long-press "save image" on phones, and blurred while the page is in the background
 * (app switcher previews). A screenshot can't be blocked from a web page, so inside the member area and
 * the panel every photo carries the viewer's name and code, visible in any screenshot.
 */
export function ProtectedImage({ src, alt, className = '', own = false }: { src: string; alt: string; className?: string; own?: boolean }) {
  const [hidden, setHidden] = useState(false);
  const label = useWatermarkLabel();
  useEffect(() => {
    const update = () => setHidden(document.visibilityState !== 'visible');
    document.addEventListener('visibilitychange', update);
    window.addEventListener('blur', update);
    window.addEventListener('focus', update);
    return () => {
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('blur', update);
      window.removeEventListener('focus', update);
    };
  }, []);
  return (
    <div
      className={`relative overflow-hidden select-none [-webkit-touch-callout:none] ${className}`}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- served by our own protected route, never cached */}
      <img
        src={src}
        alt={alt}
        draggable={false}
        loading="lazy"
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-[filter] duration-200 ${hidden ? 'blur-xl' : ''}`}
      />
      {label && !own && <WatermarkOverlay label={label} />}
      <div className="absolute inset-0" aria-hidden="true" />
    </div>
  );
}
