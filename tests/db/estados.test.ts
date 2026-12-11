import { beforeEach, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { newDb, type Db } from './harness';

let db: Db;
let nador: string, rabat: string;
let f: string, m: string, other: string, ca: string, caRabat: string;

const errorOf = (p: Promise<unknown>) => p.then(() => null, (e: Error) => e.message);
const yearsAgo = (n: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  d.setDate(d.getDate() - 10);
  return d.toISOString().slice(0, 10);
};
const HELLO = 'Bonjour, je cherche une personne sérieuse et calme.';

async function member(city: string, sex: 'male' | 'female', name: string) {
  const id = await db.seedAccount({ cityId: city });
  await db.query(`update accounts set first_name = $2, last_name = 'Real' where id = $1`, [id, name]);
  await db.as(id, (q) => q(`insert into profiles (user_id, display_name, sex, birth_date) values ($1, $2, $3, $4)`, [id, name, sex, yearsAgo(30)]));
  for (let i = 1; i <= 5; i++) {
    await db.as(id, (q) => q(`insert into photos (user_id, storage_path, position) values ($1, $2, $3)`, [id, `${id}/${randomUUID()}.webp`, i]));
  }
  await db.as(id, (q) => q(`select submit_profile()`));
  const reviewer = city === nador ? ca : caRabat;
  await db.as(reviewer, (q) => q(`select review_profile($1, true, null)`, [id]));
  return id;
}

const intro = (from: string, to: string) =>
  db.as(from, (q) => q<{ id: string }>(`select send_intro($1, $2) as id`, [to, HELLO])).then((r) => r[0].id);
const mutual = async (from: string, to: string) => {
  const id = await intro(from, to);
  await db.as(to, (q) => q(`select answer_intro($1, true)`, [id]));
  return id;
};
const send = (who: string, i: string, text = 'Bonjour') => db.as(who, (q) => q(`select send_message($1, $2)`, [i, text]));
const discover = (who: string) => db.as(who, (q) => q<{ user_id: string; dating: boolean }>(`select * from discover_members()`));
const ago = (who: string, days: number) => db.query(`update accounts set last_seen_at = now() - make_interval(days => $2) where id = $1`, [who, days]);

beforeEach(async () => {
  db = await newDb();
  await db.query(`select set_config('zawaj.chat_key_test', 'clave-de-prueba-1234567890', false)`);
  nador = await db.seedCity('Nador');
  rabat = await db.seedCity('Rabat');
  ca = await db.seedAccount({ role: 'coadmin', cityId: nador });
  caRabat = await db.seedAccount({ role: 'coadmin', cityId: rabat });
  f = await member(nador, 'female', 'Fatima');
  m = await member(rabat, 'male', 'Karim');
  other = await member(nador, 'male', 'Omar');
});

describe('inactividad', () => {
  test('existing members are recent right after deploy', async () => {
    const [{ r }] = await db.query<{ r: boolean }>(`select is_recent($1) as r`, [m]);
    expect(r).toBe(true);
  });

  test('inactive members leave discover and come back on their next visit', async () => {
    await ago(m, 31);
    expect((await discover(f)).map((r) => r.user_id)).not.toContain(m);
    await db.as(m, (q) => q(`select touch_seen()`));
    expect((await discover(f)).map((r) => r.user_id)).toContain(m);
  });

  test('touch_seen writes at most once an hour', async () => {
    await db.query(`update accounts set last_seen_at = now() - interval '10 minutes' where id = $1`, [m]);
    const before = (await db.query<{ t: string }>(`select last_seen_at::text as t from accounts where id = $1`, [m]))[0].t;
    await db.as(m, (q) => q(`select touch_seen()`));
    expect((await db.query<{ t: string }>(`select last_seen_at::text as t from accounts where id = $1`, [m]))[0].t).toBe(before);
    await db.query(`update accounts set last_seen_at = now() - interval '2 hours' where id = $1`, [m]);
    await db.as(m, (q) => q(`select touch_seen()`));
    const [{ fresh }] = await db.query<{ fresh: boolean }>(`select last_seen_at > now() - interval '1 minute' as fresh from accounts where id = $1`, [m]);
    expect(fresh).toBe(true);
  });

  test('cannot request or open an inactive member', async () => {
    await ago(m, 31);
    expect(await errorOf(intro(f, m))).toMatch(/unavailable/);
    expect(await errorOf(db.as(f, (q) => q(`select get_member($1)`, [m])))).toMatch(/not_found/);
  });

  test('mutual partners still see an inactive member and can write', async () => {
    const i = await mutual(f, m);
    await ago(m, 31);
    expect(await errorOf(db.as(f, (q) => q(`select get_member($1)`, [m])))).toBeNull();
    expect(await errorOf(send(f, i))).toBeNull();
  });

  test('inactive_days comes from settings', async () => {
    await db.query(`update app_settings set value = '5' where key = 'inactive_days'`);
    await ago(m, 6);
    expect((await discover(f)).map((r) => r.user_id)).not.toContain(m);
  });
});

describe('conociendo a alguien', () => {
  const setDating = (who: string, i: string) => db.as(who, (q) => q(`select set_dating($1)`, [i]));
  const stopDating = (who: string) => db.as(who, (q) => q(`select stop_dating()`));
  const state = (who: string, i: string) => db.as(who, (q) => q<{ s: Record<string, unknown> }>(`select conversation_state($1) as s`, [i])).then((r) => r[0].s);
  const myDating = (who: string) => db.as(who, (q) => q<{ intro_id: string; other_name: string }>(`select * from my_dating()`));

  test('dating freezes the other chats both ways, and stopping unfreezes them', async () => {
    const fm = await mutual(f, m);
    const fo = await mutual(f, other);
    await setDating(f, fm);
    expect(await errorOf(send(f, fo))).toMatch(/closed/);
    expect(await errorOf(send(other, fo))).toMatch(/closed/);
    expect(await errorOf(send(f, fm))).toBeNull();
    const s = await state(other, fo);
    expect([s.paused, s.open]).toEqual([true, false]);
    expect((await state(f, fm)).i_dating_here).toBe(true);
    expect(await errorOf(db.as(other, (q) => q(`select share_contact($1, true)`, [fo])))).toMatch(/closed/);
    await stopDating(f);
    expect(await errorOf(send(other, fo))).toBeNull();
    expect((await state(other, fo)).paused).toBe(false);
  });

  test('only one at a time', async () => {
    const fm = await mutual(f, m);
    const fo = await mutual(f, other);
    await setDating(f, fm);
    expect(await errorOf(setDating(f, fo))).toMatch(/already_dating/);
    expect((await myDating(f)).map((r) => [r.intro_id, r.other_name])).toEqual([[fm, 'Karim']]);
  });

  test('no new requests while dating, both ways', async () => {
    const d = await member(nador, 'male', 'Driss');
    const fm = await mutual(f, m);
    await setDating(f, fm);
    expect(await errorOf(intro(d, f))).toMatch(/[^_]dating|^dating/);
    const f2 = await member(nador, 'female', 'Salma');
    const o2 = await mutual(other, f2);
    await setDating(other, o2);
    expect(await errorOf(intro(f, d))).toMatch(/you_dating/);
    const seen = (await discover(d)).find((r) => r.user_id === f);
    expect(seen?.dating).toBe(true);
    const [{ g }] = await db.as(d, (q) => q<{ g: Record<string, unknown> }>(`select get_member($1) as g`, [f]));
    expect([g.dating, g.me_dating]).toEqual([true, false]);
  });

  test('pending received requests can be declined but not accepted while dating', async () => {
    const d = await member(nador, 'male', 'Driss');
    const pending = await intro(d, f);
    const fm = await mutual(f, m);
    await setDating(f, fm);
    expect(await errorOf(db.as(f, (q) => q(`select answer_intro($1, true)`, [pending])))).toMatch(/you_dating/);
    const [{ st }] = await db.query<{ st: string }>(`select status::text as st from intros where id = $1`, [pending]);
    expect(st).toBe('pending');
    expect(await errorOf(db.as(f, (q) => q(`select answer_intro($1, false)`, [pending])))).toBeNull();
  });

  test('ending the dating conversation clears it', async () => {
    const fm = await mutual(f, m);
    const fo = await mutual(f, other);
    await setDating(f, fm);
    await db.as(m, (q) => q(`select end_conversation($1)`, [fm]));
    expect(await myDating(f)).toEqual([]);
    expect(await errorOf(send(other, fo))).toBeNull();
  });

  test('deleting the partner clears it', async () => {
    const fm = await mutual(f, m);
    const fo = await mutual(f, other);
    await setDating(f, fm);
    await db.query(`delete from auth.users where id = $1`, [m]);
    const [{ di }] = await db.query<{ di: string | null }>(`select dating_intro as di from profiles where user_id = $1`, [f]);
    expect(di).toBeNull();
    expect(await errorOf(send(other, fo))).toBeNull();
  });

  test('cannot date in a closed or foreign conversation', async () => {
    const fm = await mutual(f, m);
    const fo = await mutual(f, other);
    await db.as(f, (q) => q(`select end_conversation($1)`, [fo]));
    expect(await errorOf(setDating(f, fo))).toMatch(/closed/);
    const f2 = await member(nador, 'female', 'Salma');
    expect(await errorOf(setDating(f2, fm))).toMatch(/forbidden/);
  });
});
