import { beforeEach, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { newDb, type Db } from './harness';

let db: Db;
let nador: string, rabat: string;
let f1: string, f2: string, m1: string, m2: string, mPending: string, mOff: string, ca: string;

const errorOf = (p: Promise<unknown>) => p.then(() => null, (e: Error) => e.message);
const yearsAgo = (n: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  d.setDate(d.getDate() - 10);
  return d.toISOString().slice(0, 10);
};

async function member(city: string, sex: 'male' | 'female', age: number, name: string, opts: { approve?: boolean; showReal?: boolean } = {}) {
  const id = await db.seedAccount({ cityId: city });
  await db.query(`update accounts set first_name = $2, last_name = 'Real' where id = $1`, [id, name]);
  await db.as(id, (q) =>
    q(`insert into profiles (user_id, display_name, sex, birth_date, show_real_name, about) values ($1, $2, $3, $4, $5, 'Bonjour')`, [
      id, `${name}-pseudo`, sex, yearsAgo(age), opts.showReal ?? false,
    ]),
  );
  for (let i = 1; i <= 5; i++) {
    await db.as(id, (q) => q(`insert into photos (user_id, storage_path, position) values ($1, $2, $3)`, [id, `${id}/${randomUUID()}.webp`, i]));
  }
  if (opts.approve !== false) {
    await db.as(id, (q) => q(`select submit_profile()`));
    await db.as(ca, (q) => q(`select review_profile($1, true, null)`, [id]));
  }
  return id;
}

const photosOf = (id: string) =>
  db.query<{ id: string; is_main: boolean }>(`select id, is_main from photos where user_id = $1 order by position`, [id]);
const canView = (viewer: string, photo: string) =>
  db.as(viewer, (q) => q<{ ok: boolean }>(`select can_view_photo($1) as ok`, [photo])).then((r) => r[0].ok);
const discover = (viewer: string, args: [number | null, number | null, string | null, string | null] = [null, null, null, null]) =>
  db.as(viewer, (q) => q<{ user_id: string; name: string; age: number }>(`select * from discover_members($1, $2, $3, $4)`, args));
const getMember = (viewer: string, target: string) =>
  db.as(viewer, (q) => q<{ m: { relation: string; photos: string[]; name: string; intro_id: string | null } }>(`select get_member($1) as m`, [target])).then((r) => r[0].m);
const send = (from: string, to: string, msg = 'Bonjour, je suis né en 1990 et je cherche une personne sérieuse.') =>
  db.as(from, (q) => q<{ id: string }>(`select send_intro($1, $2) as id`, [to, msg])).then((r) => r[0].id);
const answer = (who: string, intro: string, accept: boolean) => db.as(who, (q) => q(`select answer_intro($1, $2)`, [intro, accept]));

beforeEach(async () => {
  db = await newDb();
  nador = await db.seedCity('Nador');
  rabat = await db.seedCity('Rabat');
  ca = await db.seedAccount({ role: 'coadmin', cityId: nador });
  await db.as(ca, () => Promise.resolve());
  const caRabat = await db.seedAccount({ role: 'coadmin', cityId: rabat });
  void caRabat;
  f1 = await member(nador, 'female', 30, 'Fatima');
  f2 = await member(nador, 'female', 25, 'Salma', { showReal: true });
  m2 = await member(nador, 'male', 28, 'Karim');
  mPending = await member(nador, 'male', 40, 'Omar', { approve: false });
  mOff = await member(nador, 'male', 33, 'Nabil');
  await db.query(`update accounts set status = 'deactivated' where id = $1`, [mOff]);
  // m1 lives in Rabat: approved by an admin who covers all cities.
  const admin = await db.seedAccount({ role: 'admin' });
  m1 = await db.seedAccount({ cityId: rabat });
  await db.query(`update accounts set first_name = 'Youssef', last_name = 'Real' where id = $1`, [m1]);
  await db.as(m1, (q) => q(`insert into profiles (user_id, display_name, sex, birth_date) values ($1, 'Youssef-pseudo', 'male', $2)`, [m1, yearsAgo(35)]));
  for (let i = 1; i <= 5; i++) await db.as(m1, (q) => q(`insert into photos (user_id, storage_path, position) values ($1, $2, $3)`, [m1, `${m1}/${randomUUID()}.webp`, i]));
  await db.as(m1, (q) => q(`select submit_profile()`));
  await db.as(admin, (q) => q(`select review_profile($1, true, null)`, [m1]));
  // Control the "newest first" order.
  await db.query(`update profiles set reviewed_at = now() - interval '3 days' where user_id = $1`, [m2]);
  await db.query(`update profiles set reviewed_at = now() - interval '1 day' where user_id = $1`, [m1]);
});

describe('descubrir', () => {
  test('opposite sex, all cities, newest first; excludes self, same sex, draft, deactivated', async () => {
    const rows = await discover(f1);
    expect(rows.map((r) => r.user_id)).toEqual([m1, m2]);
    expect(rows[0].name).toBe('Youssef-pseudo');
    expect((await discover(m1)).map((r) => r.user_id).sort()).toEqual([f1, f2].sort());
  });

  test('real name only when chosen', async () => {
    const rows = await discover(m1);
    expect(rows.find((r) => r.user_id === f2)?.name).toBe('Salma Real');
    expect(rows.find((r) => r.user_id === f1)?.name).toBe('Fatima-pseudo');
  });

  test('filters by age and city, and pages with a cursor', async () => {
    expect((await discover(f1, [30, 40, null, null])).map((r) => r.user_id)).toEqual([m1]);
    expect((await discover(f1, [null, null, nador, null])).map((r) => r.user_id)).toEqual([m2]);
    const [first] = await db.query<{ reviewed_at: string }>(`select reviewed_at from profiles where user_id = $1`, [m1]);
    expect((await discover(f1, [null, null, null, first.reviewed_at])).map((r) => r.user_id)).toEqual([m2]);
  });

  test('a caller who is not visible gets forbidden', async () => {
    expect(await errorOf(discover(mPending))).toMatch(/forbidden/);
    expect(await errorOf(discover(mOff))).toMatch(/forbidden/);
    expect(await errorOf(discover(ca))).toMatch(/forbidden/);
  });
});

describe('ver un miembro', () => {
  test('main photo only until mutual; not_found for same sex or not visible', async () => {
    const m = await getMember(f1, m2);
    const main = (await photosOf(m2)).find((p) => p.is_main)!.id;
    expect(m.relation).toBe('none');
    expect(m.photos).toEqual([main]);
    expect(await errorOf(getMember(f1, f2))).toMatch(/not_found/);
    expect(await errorOf(getMember(f1, mPending))).toMatch(/not_found/);
    expect(await errorOf(getMember(f1, mOff))).toMatch(/not_found/);
  });

  test('relation states', async () => {
    const id = await send(f1, m2);
    expect((await getMember(f1, m2)).relation).toBe('sent');
    expect((await getMember(m2, f1)).relation).toBe('received');
    expect((await getMember(m2, f1)).intro_id).toBe(id);
    await answer(m2, id, false);
    expect((await getMember(f1, m2)).relation).toBe('declined_wait');
    const id2 = await send(f1, m1);
    await answer(m1, id2, true);
    const mm = await getMember(f1, m1);
    expect(mm.relation).toBe('mutual');
    expect(mm.photos).toHaveLength(5);
    expect((await getMember(m1, f1)).photos).toHaveLength(5);
  });
});

describe('solicitud de presentación', () => {
  test('refuses contact details and short messages, accepts normal text with a year', async () => {
    for (const bad of [
      'Appelle moi au 06 12 34 56 78 stp merci',
      'mon numero 0.6.1.2.3.4.5.6 je t attends',
      'ecris moi sur wa.me/212600000000 merci beaucoup',
      'mon email x@y.ma pour parler tranquillement',
      'regarde www.site.com pour mieux me connaitre',
      'regarde monsite.ma pour mieux me connaitre',
    ]) {
      expect(await errorOf(send(f1, m2, bad))).toMatch(/message_contact/);
    }
    expect(await errorOf(send(f1, m2, 'Bonjour'))).toMatch(/message_length/);
    expect(await errorOf(send(f1, m2, 'x'.repeat(301)))).toMatch(/message_length/);
    expect(await send(f1, m2, 'Bonjour, je suis né en 1990, j’ai 35 ans et je cherche une personne sérieuse.')).toBeTruthy();
  });

  test('one open intro per pair, reverse direction, and 30-day wait after decline', async () => {
    const id = await send(f1, m2);
    expect(await errorOf(send(f1, m2))).toMatch(/already_open/);
    expect(await errorOf(send(m2, f1))).toMatch(/they_asked_you/);
    await answer(m2, id, false);
    expect(await errorOf(send(f1, m2))).toMatch(/wait/);
    await db.query(`update intros set answered_at = now() - interval '31 days' where id = $1`, [id]);
    expect(await send(f1, m2)).toBeTruthy();
  });

  test('no intro to the same sex, to a not-visible member, or from a not-visible member', async () => {
    expect(await errorOf(send(f1, f2))).toMatch(/forbidden/);
    expect(await errorOf(send(f1, mPending))).toMatch(/forbidden/);
    expect(await errorOf(send(mPending, f1))).toMatch(/forbidden/);
  });

  test('at most 5 pending sent intros', async () => {
    const men: string[] = [];
    for (let i = 0; i < 6; i++) men.push(await member(nador, 'male', 30 + i, `Homme${i}`));
    for (let i = 0; i < 5; i++) await send(f2, men[i]);
    expect(await errorOf(send(f2, men[5]))).toMatch(/too_many_pending/);
  });

  test('only the receiver answers, once; only the sender withdraws', async () => {
    const id = await send(f1, m2);
    expect(await errorOf(answer(f1, id, true))).toMatch(/forbidden/);
    expect(await errorOf(answer(m1, id, true))).toMatch(/forbidden/);
    expect(await errorOf(db.as(m2, (q) => q(`select withdraw_intro($1)`, [id])))).toMatch(/forbidden/);
    await answer(m2, id, true);
    expect(await errorOf(answer(m2, id, false))).toMatch(/not_pending/);
    const id2 = await send(f2, m1);
    await db.as(f2, (q) => q(`select withdraw_intro($1)`, [id2]));
    expect(await errorOf(answer(m1, id2, true))).toMatch(/not_pending/);
  });

  test('my_intros and pending count', async () => {
    const id = await send(f1, m2);
    await send(f2, m2);
    const [{ n }] = await db.as(m2, (q) => q<{ n: number }>(`select pending_received_count() as n`));
    expect(n).toBe(2);
    const list = await db.as(m2, (q) => q<{ id: string; direction: string; message: string; other_name: string }>(`select * from my_intros()`));
    expect(list.filter((r) => r.direction === 'received')).toHaveLength(2);
    await answer(m2, id, false);
    const mine = await db.as(f1, (q) => q<{ status: string; message: string | null; direction: string }>(`select * from my_intros()`));
    expect(mine).toEqual([expect.objectContaining({ direction: 'sent', status: 'declined', message: null })]);
  });
});

describe('fotos', () => {
  test('main photo to the opposite sex only; album only when mutual; hidden when owner not visible', async () => {
    const ph = await photosOf(m2);
    const main = ph.find((p) => p.is_main)!.id;
    const other = ph.find((p) => !p.is_main)!.id;
    expect(await canView(f1, main)).toBe(true);
    expect(await canView(m1, main)).toBe(false);
    expect(await canView(mPending, main)).toBe(false);
    expect(await canView(f1, other)).toBe(false);
    const id = await send(f1, m2);
    expect(await canView(f1, other)).toBe(false);
    await answer(m2, id, true);
    expect(await canView(f1, other)).toBe(true);
    await db.query(`update accounts set status = 'deactivated' where id = $1`, [m2]);
    expect(await canView(f1, main)).toBe(false);
    expect(await canView(f1, other)).toBe(false);
  });
});

describe('contacto oculto', () => {
  test('owner writes and reads; invalid refused; nobody else reads; staff profile has no whatsapp', async () => {
    await db.as(f1, (q) => q(`insert into member_contacts (user_id, whatsapp) values ($1, '+212612345678')`, [f1]));
    expect(await db.as(f1, (q) => q(`select whatsapp from member_contacts`))).toEqual([{ whatsapp: '+212612345678' }]);
    expect(await errorOf(db.as(f2, (q) => q(`insert into member_contacts (user_id, whatsapp) values ($1, '12ab')`, [f2])))).not.toBeNull();
    expect(await db.as(m2, (q) => q(`select * from member_contacts`))).toEqual([]);
    expect(await db.as(ca, (q) => q(`select * from member_contacts`))).toEqual([]);
    const [{ p }] = await db.as(ca, (q) => q<{ p: Record<string, unknown> }>(`select staff_get_profile($1) as p`, [f1]));
    expect(p).not.toHaveProperty('whatsapp');
  });

  test('staff cannot read intros', async () => {
    await send(f1, m2);
    expect(await errorOf(db.as(ca, (q) => q(`select * from intros`)))).not.toBeNull();
    expect(await errorOf(db.as(f1, (q) => q(`select * from intros`)))).not.toBeNull();
  });
});

describe('contact_like agrees with the browser rules', () => {
  test('same samples', async () => {
    const refused = ['06,12,34,56,78', '06_12_34_56_78', '06*12*34*56*78', '06|12|34|56|78', '٠٦١٢٣٤٥٦٧٨', '06\u00a012\u00a034\u00a056\u00a078', 'Appelle moi au 06 12 34 56 78 stp merci', 'mon numero 0.6.1.2.3.4.5.6 je t attends', '+212-612-345-678', 'ecris moi sur wa.me/212600000000 merci beaucoup', 'mon email x@y.ma pour parler tranquillement', 'regarde www.site.com pour mieux me connaitre', 'regarde monsite.ma pour mieux me connaitre', 'HTTP://exemple'];
    const accepted = ['Bonjour, je suis né en 1990, j’ai 35 ans et je cherche une personne sérieuse.', 'مرحبا، أبحث عن شخص جاد للزواج إن شاء الله', 'J’habite à Nador depuis 2015. Je travaille dans l’enseignement.'];
    for (const t of refused) expect((await db.query<{ c: boolean }>(`select contact_like($1) as c`, [t]))[0].c, t).toBe(true);
    for (const t of accepted) expect((await db.query<{ c: boolean }>(`select contact_like($1) as c`, [t]))[0].c, t).toBe(false);
  });
});

describe('arreglos de la revisión', () => {
  test('about and job cannot carry contact details', async () => {
    expect(await errorOf(db.as(f1, (q) => q(`update profiles set about = 'WhatsApp 0612345678' where user_id = $1`, [f1])))).toMatch(/contact_in_profile/);
    expect(await errorOf(db.as(f1, (q) => q(`update profiles set job = 'insta x@y.ma' where user_id = $1`, [f1])))).toMatch(/contact_in_profile/);
    await db.as(f1, (q) => q(`update profiles set about = 'Je suis née en 1990, j’aime la lecture.' where user_id = $1`, [f1]));
  });

  test('my_intros hides people who are no longer visible', async () => {
    const id = await send(f1, m2);
    await answer(m2, id, false);
    await db.query(`update accounts set status = 'deactivated' where id = $1`, [m2]);
    const [row] = await db.as(f1, (q) => q<{ other_name: string | null; other_age: number | null; other_city: string | null; other_main_photo: string | null; other_visible: boolean }>(`select * from my_intros()`));
    expect(row).toMatchObject({ other_name: null, other_age: null, other_city: null, other_main_photo: null, other_visible: false });
  });

  test('a member back in review still sees and withdraws their intros', async () => {
    const id = await send(f1, m2);
    await db.query(`update profiles set review_status = 'in_review' where user_id = $1`, [f1]);
    const rows = await db.as(f1, (q) => q(`select * from my_intros()`));
    expect(rows).toHaveLength(1);
    await db.as(f1, (q) => q(`select withdraw_intro($1)`, [id]));
  });
});
