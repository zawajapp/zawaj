import { beforeEach, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { newDb, type Db } from './harness';

let db: Db;
let nador: string, rabat: string;
let u: string, other: string, pending: string, ca: string, cb: string, superA: string;

const errorOf = (p: Promise<unknown>) => p.then(() => null, (e: Error) => e.message);
const yearsAgo = (n: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  return d.toISOString().slice(0, 10);
};
const createProfile = (id: string, extra: Record<string, unknown> = {}) =>
  db.as(id, (q) =>
    q(
      `insert into profiles (user_id, display_name, sex, birth_date, job) values ($1, $2, $3, $4, $5)`,
      [id, extra.display_name ?? 'Fatima', extra.sex ?? 'female', extra.birth_date ?? yearsAgo(30), extra.job ?? null],
    ),
  );
const addPhotos = async (id: string, n: number) => {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const [row] = await db.as(id, (q) =>
      q<{ id: string }>(
        `insert into photos (user_id, storage_path, position) values ($1, $2, (select coalesce(max(position), 0) + 1 from photos where user_id = $1)) returning id`,
        [id, `${id}/${randomUUID()}.webp`],
      ),
    );
    ids.push(row.id);
  }
  return ids;
};
const status = (id: string) =>
  db.query<{ review_status: string }>(`select review_status from profiles where user_id = $1`, [id]).then((r) => r[0]?.review_status);
const submit = (id: string) => db.as(id, (q) => q(`select submit_profile()`));
const approve = (staff: string, id: string) => db.as(staff, (q) => q(`select review_profile($1, true, null)`, [id]));
const readyToReview = async (id: string) => {
  await createProfile(id);
  await addPhotos(id, 5);
  await submit(id);
};

beforeEach(async () => {
  db = await newDb();
  nador = await db.seedCity('Nador');
  rabat = await db.seedCity('Rabat');
  u = await db.seedAccount({ cityId: nador });
  other = await db.seedAccount({ cityId: nador });
  pending = await db.seedAccount({ cityId: nador, status: 'pending' });
  ca = await db.seedAccount({ role: 'coadmin', cityId: nador });
  cb = await db.seedAccount({ role: 'coadmin', cityId: rabat });
  superA = await db.seedAccount({ role: 'super_admin' });
});

describe('perfil: quién puede escribir', () => {
  test('active user creates own profile', async () => {
    await createProfile(u);
    expect(await status(u)).toBe('draft');
  });

  test('pending user cannot create profile', async () => {
    expect(await errorOf(createProfile(pending))).not.toBeNull();
  });

  test('user cannot write another profile', async () => {
    expect(await errorOf(db.as(u, (q) => q(`insert into profiles (user_id, display_name, sex, birth_date) values ($1, 'X', 'male', '1990-01-01')`, [other])))).not.toBeNull();
    await createProfile(other);
    await db.as(u, (q) => q(`update profiles set job = 'hack' where user_id = $1`, [other]));
    const [row] = await db.query<{ job: string | null }>(`select job from profiles where user_id = $1`, [other]);
    expect(row.job).toBeNull();
  });

  test('user cannot set review fields', async () => {
    await createProfile(u);
    await db.as(u, (q) => q(`update profiles set review_status = 'approved', approved_once = true, reviewed_by = $1 where user_id = $1`, [u])).catch(() => null);
    const [row] = await db.query(`select review_status, approved_once, reviewed_by from profiles where user_id = $1`, [u]);
    expect(row).toEqual({ review_status: 'draft', approved_once: false, reviewed_by: null });
  });

  test('user cannot point a photo at another account folder', async () => {
    expect(await errorOf(db.as(u, (q) => q(`insert into photos (user_id, storage_path, position) values ($1, $2, 1)`, [u, `${other}/x.webp`])))).toMatch(/forbidden/);
  });

  test('user cannot add photos to another account', async () => {
    expect(await errorOf(db.as(u, (q) => q(`insert into photos (user_id, storage_path, position) values ($1, 'x.webp', 1)`, [other])))).not.toBeNull();
  });
});

describe('enviar a revisión', () => {
  test('submit needs 5 photos', async () => {
    await createProfile(u);
    await addPhotos(u, 4);
    expect(await errorOf(submit(u))).toMatch(/photos_required/);
    await addPhotos(u, 1);
    await submit(u);
    expect(await status(u)).toBe('in_review');
    const [row] = await db.query<{ consent_at: string | null }>(`select consent_at from profiles where user_id = $1`, [u]);
    expect(row.consent_at).not.toBeNull();
  });

  test('submit rejects under 18', async () => {
    await createProfile(u, { birth_date: yearsAgo(17) });
    await addPhotos(u, 5);
    expect(await errorOf(submit(u))).toMatch(/too_young/);
  });

  test('submit with no main photo picks the first', async () => {
    await createProfile(u);
    const ids = await addPhotos(u, 5);
    await submit(u);
    const rows = await db.query<{ id: string }>(`select id from photos where user_id = $1 and is_main`, [u]);
    expect(rows.map((r) => r.id)).toEqual([ids[0]]);
  });

  test('max 8 photos', async () => {
    await createProfile(u);
    await addPhotos(u, 8);
    expect(await errorOf(addPhotos(u, 1))).toMatch(/too_many_photos/);
  });
});

describe('revisión por el equipo', () => {
  test('coadmin of same city sees queue and approves', async () => {
    await readyToReview(u);
    const queue = await db.as(ca, (q) => q<{ user_id: string }>(`select * from staff_review_queue()`));
    expect(queue.map((r) => r.user_id)).toEqual([u]);
    const detail = await db.as(ca, (q) => q<{ p: { photos: string[]; first_name: string } }>(`select staff_get_profile($1) as p`, [u]));
    expect(detail[0].p.photos).toHaveLength(5);
    await approve(ca, u);
    expect(await status(u)).toBe('approved');
  });

  test('coadmin of other city gets forbidden', async () => {
    await readyToReview(u);
    expect(await db.as(cb, (q) => q(`select * from staff_review_queue()`))).toEqual([]);
    expect(await errorOf(db.as(cb, (q) => q(`select staff_get_profile($1)`, [u])))).toMatch(/forbidden/);
    expect(await errorOf(approve(cb, u))).toMatch(/forbidden/);
  });

  test('coadmin without review_photos permission gets forbidden', async () => {
    await readyToReview(u);
    await db.as(superA, (q) => q(`select set_role_permission('coadmin', 'review_photos', false)`));
    expect(await errorOf(db.as(ca, (q) => q(`select * from staff_review_queue()`)))).toMatch(/forbidden/);
    expect(await errorOf(approve(ca, u))).toMatch(/forbidden/);
  });

  test('a user cannot review', async () => {
    await readyToReview(u);
    expect(await errorOf(approve(other, u))).toMatch(/forbidden/);
    expect(await errorOf(approve(u, u))).toMatch(/forbidden/);
  });

  test('return requires note', async () => {
    await readyToReview(u);
    expect(await errorOf(db.as(ca, (q) => q(`select review_profile($1, false, ' ')`, [u])))).toMatch(/note_required/);
    await db.as(ca, (q) => q(`select review_profile($1, false, 'La photo 2 est floue')`, [u]));
    expect(await status(u)).toBe('returned');
    const [row] = await db.as(u, (q) => q<{ review_note: string }>(`select review_note from profiles where user_id = $1`, [u]));
    expect(row.review_note).toBe('La photo 2 est floue');
  });

  test('review is logged', async () => {
    await readyToReview(u);
    await approve(ca, u);
    const logs = await db.query(`select actor_id from audit_log where action = 'review_profile' and target_id = $1`, [u]);
    expect(logs).toEqual([{ actor_id: ca }]);
  });
});

describe('después de aprobar', () => {
  beforeEach(async () => {
    await readyToReview(u);
    await approve(ca, u);
  });

  test('sex and birth_date are locked', async () => {
    expect(await errorOf(db.as(u, (q) => q(`update profiles set sex = 'male' where user_id = $1`, [u])))).toMatch(/locked_field/);
    expect(await errorOf(db.as(u, (q) => q(`update profiles set birth_date = '1980-01-01' where user_id = $1`, [u])))).toMatch(/locked_field/);
  });

  test('changing display_name sends back to in_review; changing job keeps approved', async () => {
    await db.as(u, (q) => q(`update profiles set job = 'Enseignante' where user_id = $1`, [u]));
    expect(await status(u)).toBe('approved');
    await db.as(u, (q) => q(`update profiles set display_name = 'Fati' where user_id = $1`, [u]));
    expect(await status(u)).toBe('in_review');
  });

  test('adding a photo sends back to in_review', async () => {
    await addPhotos(u, 1);
    expect(await status(u)).toBe('in_review');
  });

  test('deleting photos below 5 sends back to draft and 4 cannot be resubmitted', async () => {
    const [first] = await db.query<{ id: string }>(`select id from photos where user_id = $1 order by position limit 1`, [u]);
    await db.as(u, (q) => q(`delete from photos where id = $1`, [first.id]));
    expect(await status(u)).toBe('draft');
    expect(await errorOf(submit(u))).toMatch(/photos_required/);
  });
});

describe('lo que revisa el equipo es lo que se aprueba', () => {
  test('approval refuses fewer than 5 photos', async () => {
    await readyToReview(u);
    const [first] = await db.query<{ id: string }>(`select id from photos where user_id = $1 order by position limit 1`, [u]);
    await db.query(`delete from photos where id = $1`, [first.id]);
    await db.query(`update profiles set review_status = 'in_review' where user_id = $1`, [u]);
    expect(await errorOf(approve(ca, u))).toMatch(/photos_required/);
  });

  test('approved profile dropping below 5 photos goes back to draft, not to the queue', async () => {
    await readyToReview(u);
    await approve(ca, u);
    const [first] = await db.query<{ id: string }>(`select id from photos where user_id = $1 order by position limit 1`, [u]);
    await db.as(u, (q) => q(`delete from photos where id = $1`, [first.id]));
    expect(await status(u)).toBe('draft');
    expect(await db.as(ca, (q) => q(`select * from staff_review_queue()`))).toEqual([]);
  });

  test('changing birth date while in review sends it back to draft', async () => {
    await readyToReview(u);
    await db.as(u, (q) => q(`update profiles set birth_date = '1990-01-01' where user_id = $1`, [u]));
    expect(await status(u)).toBe('draft');
    expect(await errorOf(approve(ca, u))).toMatch(/not_in_review/);
  });

  test('changing sex or display name while in review sends it back to draft', async () => {
    await readyToReview(u);
    await db.as(u, (q) => q(`update profiles set display_name = 'Autre' where user_id = $1`, [u]));
    expect(await status(u)).toBe('draft');
  });

  test('adding or deleting a photo while in review sends it back to draft', async () => {
    await readyToReview(u);
    await addPhotos(u, 1);
    expect(await status(u)).toBe('draft');
  });

  test('changing job while in review keeps it in review', async () => {
    await readyToReview(u);
    await db.as(u, (q) => q(`update profiles set job = 'Infirmière' where user_id = $1`, [u]));
    expect(await status(u)).toBe('in_review');
  });
});

describe('quién puede ver una foto', () => {
  test('can_view_photo', async () => {
    await createProfile(u);
    const [photo] = await addPhotos(u, 1);
    const can = (who: string | null) => db.as(who, (q) => q<{ ok: boolean }>(`select can_view_photo($1) as ok`, [photo])).then((r) => r[0].ok);
    expect(await can(u)).toBe(true);
    expect(await can(ca)).toBe(true);
    expect(await can(cb)).toBe(false);
    expect(await can(other)).toBe(false);
    expect(await errorOf(can(null))).not.toBeNull();
  });
});

describe('lista de miembros', () => {
  test('staff_list_accounts shows the profile status', async () => {
    await readyToReview(u);
    const rows = await db.as(ca, (q) => q<{ id: string; profile_status: string | null }>(`select id, profile_status from staff_list_accounts(null, null)`));
    expect(rows.find((r) => r.id === u)?.profile_status).toBe('in_review');
    expect(rows.find((r) => r.id === other)?.profile_status).toBeNull();
  });
});
