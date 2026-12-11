export type Sex = 'male' | 'female';

/** Rose for women, blue for men: the class sets --tone / --tone-soft / --tone-ink for everything inside. */
export const toneClass = (sex: Sex | null | undefined) => (sex ? `tone-${sex}` : '');

/** Members only ever see people of the other sex. */
export const otherSex = (sex: Sex | null | undefined): Sex | null => (sex === 'female' ? 'male' : sex === 'male' ? 'female' : null);
