import { describe, expect, test } from 'vitest';
import { containsContact, normalizeWhatsapp } from '@/lib/intros/rules';

describe('containsContact (same rules as SQL contact_like)', () => {
  test.each([
    '06,12,34,56,78',
    '06_12_34_56_78',
    '06*12*34*56*78',
    '06|12|34|56|78',
    '٠٦١٢٣٤٥٦٧٨',
    '06\u00a012\u00a034\u00a056\u00a078',
    'Appelle moi au 06 12 34 56 78 stp merci',
    'mon numero 0.6.1.2.3.4.5.6 je t attends',
    '+212-612-345-678',
    'ecris moi sur wa.me/212600000000 merci beaucoup',
    'mon email x@y.ma pour parler tranquillement',
    'regarde www.site.com pour mieux me connaitre',
    'regarde monsite.ma pour mieux me connaitre',
    'HTTP://exemple',
  ])('refuses %s', (t) => expect(containsContact(t)).toBe(true));

  test.each([
    'Bonjour, je suis né en 1990, j’ai 35 ans et je cherche une personne sérieuse.',
    'مرحبا، أبحث عن شخص جاد للزواج إن شاء الله',
    'J’habite à Nador depuis 2015. Je travaille dans l’enseignement.',
  ])('accepts %s', (t) => expect(containsContact(t)).toBe(false));
});

describe('normalizeWhatsapp', () => {
  test('keeps digits and a leading +', () => {
    expect(normalizeWhatsapp('+212 6 12-34-56-78')).toBe('+212612345678');
    expect(normalizeWhatsapp('(06) 12.34.56.78')).toBe('0612345678');
  });
  test('rejects short or invalid', () => {
    expect(normalizeWhatsapp('12345')).toBeNull();
    expect(normalizeWhatsapp('06 12 ab 56 78')).toBeNull();
    expect(normalizeWhatsapp('')).toBeNull();
  });
});
