/** Keeps a redirect target on this site: only plain same-origin paths pass, anything else becomes '/'. */
export function safeNext(next: string | null | undefined, origin: string): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return '/';
  try {
    const url = new URL(next, origin);
    if (url.origin !== new URL(origin).origin) return '/';
    return url.pathname + url.search;
  } catch {
    return '/';
  }
}
