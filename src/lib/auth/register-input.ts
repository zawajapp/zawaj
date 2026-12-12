import { z } from 'zod';

/** The sign-up form. `terms` is the "I accept the conditions" box: a browser sends 'on' when it is ticked. */
export const RegisterInput = z.object({
  email: z.string().trim().email(),
  password: z.string().min(10),
  cityId: z.string().uuid(),
  terms: z.literal('on'),
});

export type RegisterError = 'weakPassword' | 'cityRequired' | 'terms' | 'invalid';

/** The message to show for the first field that failed. */
export function registerError(error: z.ZodError): RegisterError {
  const field = error.issues[0]?.path[0];
  if (field === 'password') return 'weakPassword';
  if (field === 'cityId') return 'cityRequired';
  if (field === 'terms') return 'terms';
  return 'invalid';
}
