'use client';
import { useEffect } from 'react';
import { useRouter } from '@/i18n/navigation';

/**
 * Re-reads the page from the server when the member comes back to it (tab, app or window),
 * so a decision taken by the centre's team in the meantime shows up without reloading.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 5000) return;
      last = Date.now();
      router.refresh();
    };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [router]);
  return null;
}
