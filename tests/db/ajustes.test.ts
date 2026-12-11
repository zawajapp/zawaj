import { beforeEach, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { newDb, type Db } from './harness';
import { SETTING_KEYS, SETTING_LIMITS } from '@/lib/settings/limits';

let db: Db;
let nador: string;
let f: string, m: string, ca: string, admin: string, owner: string;

const errorOf = (p: Promise<unknown>) => p.then(() => null, (e: Error) => e.message);
const yearsAgo = (n: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  d.setDate(d.getDate() - 10);
  return d.toISOString().slice(0, 10);
};
const HELLO = 'Bonjour, je cherche une personne sérieuse et calme.';

async function member(sex: 'male' | 'female', name: string) {
  const id = await db.seedAccount({ cityId: nador });
  await db.query(`update accounts set first_name = $2, last_name = 'Real' where id = $1`, [id, name]);
  await db.as(id, (q) => q(`insert into profiles (user_id, display_name, sex, birth_date) values ($1, $2, $3, $4)`, [id, name, sex, yearsAgo(30)]));
  for (let i = 1; i <= 5; i++) {
    await db.as(id, (q) => q(`insert into photos (user_id, storage_path, position) values ($1, $2, $3)`, [id, `${id}/${randomUUID()}.webp`, i]));
  }
  await db.as(id, (q) => q(`select submit_profile()`));
  await db.as(ca, (q) => q(`select review_profile($1, true, null)`, [id]));
  return id;
}

const set = (who: string, key: string, value: number) => db.as(who, (q) => q(`select set_setting($1, $2)`, [key, value]));
const settings = (who: string) => db.as(who, (q) => q<{ s: Record<string, number> }>(`select public_settings() as s`)).then((r) => r[0].s);
const intro = (from: string, to: string) =>
  db.as(from, (q) => q<{ id: string }>(`select send_intro($1, $2) as id`, [to, HELLO])).then((r) => r[0].id);

beforeEach(async () => {
  db = await newDb();
  await db.query(`select set_config('zawaj.chat_key_test', 'clave-de-prueba-1234567890', false)`);
  nador = await db.seedCity('Nador');
  ca = await db.seedAccount({ role: 'coadmin', cityId: nador });
  admin = await db.seedAccount({ role: 'admin', cityId: null });
  owner = await db.seedAccount({ role: 'super_admin', cityId: null });
  f = await member('female', 'Fatima');
  m = await member('male', 'Karim');
});

describe('ajustes', () => {
  test('super admin changes every setting within limits', async () => {
    for (const key of SETTING_KEYS) {
      const { min, max } = SETTING_LIMITS[key];
      expect(await errorOf(set(owner, key, min))).toBeNull();
      expect(await errorOf(set(owner, key, max))).toBeNull();
      expect(await errorOf(set(owner, key, min - 1))).toMatch(/out_of_range/);
      expect(await errorOf(set(owner, key, max + 1))).toMatch(/out_of_range/);
      expect(Number((await settings(owner))[key])).toBe(max);
    }
  });

  test('nobody else changes settings', async () => {
    expect(await errorOf(set(admin, 'max_pending', 3))).toMatch(/forbidden/);
    expect(await errorOf(set(ca, 'max_pending', 3))).toMatch(/forbidden/);
    expect(await errorOf(set(f, 'max_pending', 3))).toMatch(/forbidden/);
    expect(await errorOf(set(owner, 'photos_min', 3))).toMatch(/unknown_setting/);
  });

  test('changes are in the audit log', async () => {
    await set(owner, 'max_pending', 3);
    const [row] = await db.query<{ action: string; details: Record<string, unknown> }>(`select action, details from audit_log where action = 'set_setting'`);
    expect(row.details).toEqual({ key: 'max_pending', from: 5, to: 3 });
  });

  test('declined wait follows the setting', async () => {
    const i = await intro(f, m);
    await db.as(m, (q) => q(`select answer_intro($1, false)`, [i]));
    expect(await errorOf(intro(f, m))).toMatch(/wait/);
    await set(owner, 'declined_wait_days', 0);
    expect(await errorOf(intro(f, m))).toBeNull();
  });

  test('max pending follows the setting and keeps existing ones', async () => {
    const others = [await member('male', 'Omar'), await member('male', 'Driss'), await member('male', 'Said')];
    for (const o of others) await intro(f, o);
    await set(owner, 'max_pending', 2);
    const [{ n }] = await db.query<{ n: number }>(`select count(*)::int as n from intros where from_id = $1 and status = 'pending'`, [f]);
    expect(n).toBe(3);
    expect(await errorOf(intro(f, m))).toMatch(/too_many_pending/);
  });

  test('members read the public settings', async () => {
    const s = await settings(f);
    expect(Object.keys(s).sort()).toEqual([...SETTING_KEYS].sort());
    expect(Object.values(s).every((v) => typeof v === 'number')).toBe(true);
  });
});

describe('aviso en tiempo real', () => {
  let chat: string;
  const listen = (who: string, topic: string) => db.as(who, (q) => q<{ ok: boolean }>(`select can_listen_chat($1) as ok`, [topic])).then((r) => r[0].ok);
  const send = (who: string, text: string) => db.as(who, (q) => q(`select send_message($1, $2)`, [chat, text]));
  const fakeRealtime = async (body: string) => {
    await db.query(`create schema if not exists realtime`);
    await db.query(`create table if not exists realtime.sent (payload jsonb, event text, topic text, private boolean)`);
    await db.query(`create or replace function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language plpgsql as $$ begin ${body} end $$`);
  };

  beforeEach(async () => {
    chat = await intro(f, m);
    await db.as(m, (q) => q(`select answer_intro($1, true)`, [chat]));
  });

  test('only participants can listen', async () => {
    const other = await member('male', 'Omar');
    expect(await listen(f, `chat:${chat}`)).toBe(true);
    expect(await listen(m, `chat:${chat}`)).toBe(true);
    expect(await listen(other, `chat:${chat}`)).toBe(false);
    expect(await listen(f, 'chat:no-es-uuid')).toBe(false);
    expect(await listen(f, 'otra cosa')).toBe(false);
  });

  test('a new message sends a notice without its text', async () => {
    await fakeRealtime(`insert into realtime.sent values (payload, event, topic, private);`);
    await send(f, 'Bonjour Karim, secret');
    const rows = await db.query<{ payload: Record<string, unknown>; event: string; topic: string; private: boolean }>(`select * from realtime.sent`);
    expect(rows).toEqual([{ payload: { intro: chat }, event: 'new', topic: `chat:${chat}`, private: true }]);
  });

  test('a failing notice never blocks the message', async () => {
    await fakeRealtime(`raise exception 'realtime down';`);
    expect(await errorOf(send(f, 'Bonjour Karim'))).toBeNull();
    const msgs = await db.as(m, (q) => q<{ body: string }>(`select * from get_messages($1, null)`, [chat]));
    expect(msgs.map((x) => x.body)).toEqual(['Bonjour Karim']);
  });
});
