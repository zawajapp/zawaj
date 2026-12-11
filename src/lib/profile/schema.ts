import { z } from 'zod';

export const MARITAL = ['never', 'divorced', 'widowed'] as const;
export const YES_NO_MAYBE = ['yes', 'no', 'maybe'] as const;
export const PRACTICE = ['practising', 'moderate', 'little'] as const;
export const MIN_PHOTOS = 5;
export const MAX_PHOTOS = 8;

/** Empty form values ("" or spaces) become null. */
const blankToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);
const optionalText = (max: number) =>
  z.preprocess(blankToNull, z.string().trim().max(max).nullable().default(null));
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(blankToNull, z.enum(values).nullable().default(null));

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d) <= new Date(), 'date');

/** The member's own profile form, with the same limits as the database. */
export const ProfileInput = z.object({
  displayName: z.string().trim().min(2).max(30),
  showRealName: z.preprocess((v) => v === 'on' || v === true, z.boolean()).default(false),
  sex: z.enum(['male', 'female']),
  birthDate: isoDate,
  maritalPast: optionalEnum(MARITAL),
  childrenCount: z.preprocess(blankToNull, z.coerce.number().int().min(0).max(20).nullable().default(null)),
  wantsChildren: optionalEnum(YES_NO_MAYBE),
  willingToMove: optionalEnum(YES_NO_MAYBE),
  practice: optionalEnum(PRACTICE),
  job: optionalText(60),
  about: optionalText(500),
});
export type ProfileInput = z.infer<typeof ProfileInput>;

/** Full years between a birth date (YYYY-MM-DD) and today. */
export function ageFrom(birth: string, today: Date = new Date()): number {
  const [y, m, d] = birth.split('-').map(Number);
  let age = today.getFullYear() - y;
  const before = today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d);
  if (before) age -= 1;
  return age;
}
