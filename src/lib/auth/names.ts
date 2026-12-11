/** Same cleaning as public.clean_name in the database: trim and collapse repeated spaces. */
export const cleanName = (t: string) => t.trim().replace(/\s+/g, ' ');

/** 2–40 characters after cleaning, as the database requires. */
export const isValidName = (t: string) => {
  const n = cleanName(t);
  return n.length >= 2 && n.length <= 40;
};
