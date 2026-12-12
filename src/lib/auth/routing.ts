import { locales } from '@/i18n/config';

export type Role = 'user' | 'coadmin' | 'admin' | 'super_admin';
export type Status = 'pending' | 'active' | 'deactivated' | 'married';
export type Session = {
  role: Role | null;
  status: Status | null;
  aal: 'aal1' | 'aal2';
  mfaEnrolled: boolean;
  /** Set when a team member was given a provisional password: they must choose their own first. */
  mustChangePassword?: boolean;
};

const PUBLIC = ['/login', '/register'];
/** Readable by anyone, signed in or not, in any state. */
const OPEN = ['/privacy', '/terms'];

export function stripLocale(path: string): string {
  const [, first, ...rest] = path.split('/');
  if ((locales as readonly string[]).includes(first)) return '/' + rest.join('/');
  return path;
}

const under = (path: string, base: string) => path === base || path.startsWith(base + '/');

/** Where a request for `path` should be sent, or null if it may stay. Paths may carry a locale prefix. */
export function resolveRoute(rawPath: string, s: Session): string | null {
  const path = stripLocale(rawPath) || '/';
  if (OPEN.some((p) => under(path, p))) return null;
  const isPublic = PUBLIC.some((p) => under(path, p));

  if (!s.role) return isPublic ? null : '/login';
  if (s.status === 'deactivated') return under(path, '/login') ? null : '/login?blocked=1';
  // Anyone signed in may set a new password (invitation or recovery link).
  if (under(path, '/new-password')) return null;
  if (s.mustChangePassword) return '/new-password';
  // A married member only sees the congratulations page (and may still reset a password above).
  if (s.status === 'married') return under(path, '/married') ? null : '/married';

  const staff = s.role !== 'user';
  if (staff) {
    // The second factor is optional; whoever turned it on must use it.
    if (under(path, '/admin/mfa')) return null;
    if (s.mfaEnrolled && s.aal !== 'aal2') return '/admin/mfa';
    return under(path, '/admin') ? null : '/admin';
  }

  // usuario
  const home = s.status === 'pending' ? '/activate' : '/app';
  if (isPublic || under(path, '/admin')) return home;
  if (under(path, '/activate')) return s.status === 'pending' ? null : '/app';
  if (under(path, '/app')) return s.status === 'pending' ? '/activate' : null;
  return home;
}
