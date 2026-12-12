export type SignUpState = { error?: 'invalid' | 'emailTaken' | 'weakPassword' | 'cityRequired' | 'names' | 'terms' | 'generic'; done?: boolean };

/**
 * Maps a Supabase sign-up error to what the form shows. The database refuses banned emails with a
 * generic "Database error": answer as if it worked, so the form never reveals that an email was expelled.
 */
export function signUpErrorToState(message: string): SignUpState {
  if (/database error|banned/i.test(message)) return { done: true };
  if (/password/i.test(message)) return { error: 'weakPassword' };
  return { error: 'generic' };
}
