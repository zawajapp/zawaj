// Same rules as public.contact_like in the database (0012_encontrarse.sql): keep them in step.

export const INTRO_MIN = 20;
export const INTRO_MAX = 300;

/** True when the text tries to pass a phone number, a link or an email. */
export function containsContact(text: string): boolean {
  const joined = text.replace(/([0-9])[\s.()/-]+(?=[0-9])/g, '$1');
  return (
    /[0-9]{6,}/.test(joined) ||
    /(https?|www\.|@)/i.test(text) ||
    /[\p{L}\p{N}_]+\.(com|ma|net|org|fr|me|io|ly|co)([^\p{L}\p{N}]|$)/iu.test(text)
  );
}

/** "+212 6 12-34-56-78" → "+212612345678"; null when it isn't 8–15 digits. */
export function normalizeWhatsapp(value: string): string | null {
  const v = value.trim().replace(/[\s.()-]/g, '');
  return /^\+?[0-9]{8,15}$/.test(v) ? v : null;
}
