export type DeleteError = 'wrong_password' | 'generic';

/** Supabase answers a wrong password with "Invalid login credentials". */
export const parseDeleteError = (m: string): DeleteError => (/invalid login credentials/i.test(m) ? 'wrong_password' : 'generic');
