import { beforeEach, describe, expect, test } from 'vitest';
import { randomUUID } from 'node:crypto';
import { newDb, type Db } from './harness';

let db: Db;
let nador: string, rabat: string;
let f: string, m: string, other: string, ca: string, caRabat: string;
let intro: string;

const errorOf = (p: Promise<unknown>) => p.then(() => null, (e: Error) => e.message);
const yearsAgo = (n: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  d.setDate(d.getDate() - 10);
  return d.toISOString().slice(0, 10);
};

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

const send = (who: string, text: string, i = intro) => db.as(who, (q) => q<{ id: string }>(`select send_message($1, $2) as id`, [i, text])).then((r) => r[0].id);
const read = (who: string, i = intro) => db.as(who, (q) => q<{ id: string; mine: boolean; body: string }>(`select * from get_messages($1, null)`, [i]));
const state = (who: string, i = intro) => db.as(who, (q) => q<{ s: Record<string, unknown> }>(`select conversation_state($1) as s`, [i])).then((r) => r[0].s);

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
  const [{ id }] = await db.as(f, (q) => q<{ id: string }>(`select send_intro($1, 'Bonjour, je cherche une personne sérieuse et calme.') as id`, [m]));
  intro = id;
  await db.as(m, (q) => q(`select answer_intro($1, true)`, [intro]));
});

describe('mensajes', () => {
  test('participants exchange messages; stored encrypted; table not readable', async () => {
    await send(f, 'Bonjour Karim, comment allez-vous ?');
    await send(m, 'Très bien merci, et vous ?');
    const mine = await read(f);
    expect(mine.map((r) => [r.mine, r.body])).toEqual([
      [true, 'Bonjour Karim, comment allez-vous ?'],
      [false, 'Très bien merci, et vous ?'],
    ]);
    const [raw] = await db.query<{ body: Uint8Array }>(`select body from messages limit 1`);
    expect(Buffer.from(raw.body).toString('utf8')).not.toContain('Bonjour');
    expect(await errorOf(db.as(f, (q) => q(`select * from messages`)))).not.toBeNull();
    expect(await errorOf(db.as(ca, (q) => q(`select * from messages`)))).not.toBeNull();
  });

  test('outsiders, staff and not-visible participants cannot read or write', async () => {
    await send(f, 'Bonjour Karim');
    expect(await errorOf(read(other))).toMatch(/forbidden/);
    expect(await errorOf(read(ca))).toMatch(/forbidden/);
    expect(await errorOf(send(other, 'hola'))).toMatch(/forbidden/);
    await db.query(`update accounts set status = 'deactivated' where id = $1`, [m]);
    expect(await errorOf(send(f, 'Vous êtes là ?'))).toMatch(/closed/);
    expect((await read(f)).length).toBe(1);
  });

  test('length, contact and rate limits', async () => {
    expect(await errorOf(send(f, '   '))).toMatch(/message_length/);
    expect(await errorOf(send(f, 'x'.repeat(1001)))).toMatch(/message_length/);
    expect(await errorOf(send(f, 'mon numéro 06,12,34,56,78'))).toMatch(/message_contact/);
    await db.query(`update app_settings set value = '3' where key = 'messages_per_minute'`);
    for (let i = 0; i < 3; i++) await send(f, `message ${i}`);
    expect(await errorOf(send(f, 'encore'))).toMatch(/slow_down/);
  });

  test('unread count and conversation list', async () => {
    await send(m, 'Salam Fatima');
    const [{ n }] = await db.as(f, (q) => q<{ n: number }>(`select unread_count() as n`));
    expect(n).toBe(1);
    const list = await db.as(f, (q) => q<{ intro_id: string; other_name: string; last_body: string; unread: boolean }>(`select * from my_conversations()`));
    expect(list).toEqual([expect.objectContaining({ intro_id: intro, other_name: 'Karim', last_body: 'Salam Fatima', unread: true })]);
    await read(f);
    const [{ n: after }] = await db.as(f, (q) => q<{ n: number }>(`select unread_count() as n`));
    expect(after).toBe(0);
  });
});

describe('compartir contacto', () => {
  test('number only when both shared; needs a number; cannot unshare after both', async () => {
    expect(await errorOf(db.as(f, (q) => q(`select share_contact($1, true)`, [intro])))).toMatch(/no_whatsapp/);
    await db.as(f, (q) => q(`insert into member_contacts (user_id, whatsapp) values ($1, '+212611111111')`, [f]));
    await db.as(m, (q) => q(`insert into member_contacts (user_id, whatsapp) values ($1, '+212622222222')`, [m]));
    await db.as(f, (q) => q(`select share_contact($1, true)`, [intro]));
    expect((await state(m)).other_whatsapp).toBeUndefined();
    expect(await state(m)).toMatchObject({ they_shared: true, i_shared: false });
    await db.as(f, (q) => q(`select share_contact($1, false)`, [intro]));
    expect(await state(m)).toMatchObject({ they_shared: false });
    await db.as(f, (q) => q(`select share_contact($1, true)`, [intro]));
    await db.as(m, (q) => q(`select share_contact($1, true)`, [intro]));
    expect((await state(m)).other_whatsapp).toBe('+212611111111');
    expect((await state(f)).other_whatsapp).toBe('+212622222222');
    expect(await errorOf(db.as(f, (q) => q(`select share_contact($1, false)`, [intro])))).toMatch(/already_shared/);
    expect(await errorOf(state(other))).toMatch(/forbidden/);
    await db.query(`update accounts set status = 'deactivated' where id = $1`, [m]);
    expect((await state(f)).other_whatsapp).toBeUndefined();
  });
});

describe('terminar la conversación', () => {
  test('closes chat and album; new intro waits 24h', async () => {
    const [{ id: photo }] = await db.query<{ id: string }>(`select id from photos where user_id = $1 and not is_main limit 1`, [m]);
    expect((await db.as(f, (q) => q<{ ok: boolean }>(`select can_view_photo($1) as ok`, [photo])))[0].ok).toBe(true);
    expect(await errorOf(db.as(other, (q) => q(`select end_conversation($1)`, [intro])))).toMatch(/forbidden/);
    await db.as(m, (q) => q(`select end_conversation($1)`, [intro]));
    expect(await errorOf(send(f, 'Pourquoi ?'))).toMatch(/closed/);
    expect((await db.as(f, (q) => q<{ ok: boolean }>(`select can_view_photo($1) as ok`, [photo])))[0].ok).toBe(false);
    expect(await state(f)).toMatchObject({ status: 'ended', open: false });
    expect(await errorOf(db.as(f, (q) => q(`select send_intro($1, 'Bonjour à nouveau, pouvons-nous reparler ?')`, [m])))).toMatch(/ended_wait/);
    await db.query(`update intros set answered_at = now() - interval '25 hours' where id = $1`, [intro]);
    expect(await db.as(f, (q) => q(`select send_intro($1, 'Bonjour à nouveau, pouvons-nous reparler ?')`, [m]))).toHaveLength(1);
  });
});

describe('denuncias', () => {
  test('reporter attaches only messages of that conversation; staff of the reported city sees them', async () => {
    const a = await send(m, 'Envoie moi de l’argent');
    await send(f, 'Non merci');
    const [{ id: foreignIntro }] = await db.as(other, (q) => q<{ id: string }>(`select send_intro($1, 'Bonjour, je cherche une personne sérieuse et calme.') as id`, [f]));
    await db.as(f, (q) => q(`select answer_intro($1, true)`, [foreignIntro]));
    const foreign = await send(other, 'Message ailleurs', foreignIntro);
    const [{ id }] = await db.as(f, (q) => q<{ id: string }>(`select report_member($1, $2, 'money', 'Il demande de l’argent', $3::uuid[]) as id`, [m, intro, [a, foreign]]));
    expect(id).toBeTruthy();
    expect(await errorOf(db.as(ca, (q) => q(`select * from staff_list_reports('open')`)))).toBeNull();
    expect(await db.as(ca, (q) => q(`select * from staff_list_reports('open')`))).toEqual([]);
    const rows = await db.as(caRabat, (q) => q<{ snapshot: { from: string; body: string }[]; reason: string }>(`select * from staff_list_reports('open')`));
    expect(rows).toHaveLength(1);
    expect(rows[0].reason).toBe('money');
    expect(rows[0].snapshot).toEqual([expect.objectContaining({ from: 'reported', body: 'Envoie moi de l’argent' })]);
  });

  test('validation and permissions', async () => {
    expect(await errorOf(db.as(f, (q) => q(`select report_member($1, null, 'bad', null, null)`, [m])))).toMatch(/reason/);
    expect(await errorOf(db.as(f, (q) => q(`select report_member($1, null, 'fake', $2, null)`, [m, 'x'.repeat(501)])))).toMatch(/note_length/);
    expect(await errorOf(db.as(f, (q) => q(`select report_member($1, null, 'fake', null, null)`, [f])))).toMatch(/forbidden/);
    const [{ id }] = await db.as(f, (q) => q<{ id: string }>(`select report_member($1, null, 'fake', null, null) as id`, [m]));
    await db.as(caRabat, (q) => q(`select set_role_permission('coadmin', 'view_reports', false)`)).catch(() => null);
    const superA = await db.seedAccount({ role: 'super_admin' });
    await db.as(superA, (q) => q(`select set_role_permission('coadmin', 'view_reports', false)`));
    expect(await errorOf(db.as(caRabat, (q) => q(`select * from staff_list_reports('open')`)))).toMatch(/forbidden/);
    await db.as(superA, (q) => q(`select set_role_permission('coadmin', 'view_reports', true)`));
    expect(await errorOf(db.as(ca, (q) => q(`select close_report($1, 'ok merci')`, [id])))).toMatch(/forbidden/);
    expect(await errorOf(db.as(caRabat, (q) => q(`select close_report($1, ' ')`, [id])))).toMatch(/note_required/);
    await db.as(caRabat, (q) => q(`select close_report($1, 'Vérifié, profil désactivé')`, [id]));
    expect(await db.as(caRabat, (q) => q(`select * from staff_list_reports('open')`))).toEqual([]);
    const logs = await db.query(`select 1 from audit_log where action = 'close_report'`);
    expect(logs).toHaveLength(1);
    expect(await errorOf(db.as(f, (q) => q(`select * from reports`)))).not.toBeNull();
  });
});

describe('arreglos de la revisión (fase 4)', () => {
  test('participants read an ended conversation, but cannot write or share', async () => {
    await send(f, 'Bonjour');
    await db.as(f, (q) => q(`select end_conversation($1)`, [intro]));
    expect((await read(m)).map((r) => r.body)).toEqual(['Bonjour']);
    expect(await errorOf(send(m, 'Encore là ?'))).toMatch(/closed/);
    await db.as(m, (q) => q(`insert into member_contacts (user_id, whatsapp) values ($1, '+212622222222')`, [m]));
    expect(await errorOf(db.as(m, (q) => q(`select share_contact($1, true)`, [intro])))).toMatch(/closed/);
  });

  test('chat_key and setting_int are not callable by members', async () => {
    expect(await errorOf(db.as(f, (q) => q(`select chat_key()`)))).toMatch(/permission denied/);
    expect(await errorOf(db.as(f, (q) => q(`select setting_int('end_wait_hours')`)))).toMatch(/permission denied/);
  });

  test('a report cannot use a conversation that is not between reporter and target', async () => {
    const [{ id: otherIntro }] = await db.as(other, (q) => q<{ id: string }>(`select send_intro($1, 'Bonjour, je cherche une personne sérieuse et calme.') as id`, [f]));
    await db.as(f, (q) => q(`select answer_intro($1, true)`, [otherIntro]));
    expect(await errorOf(db.as(f, (q) => q(`select report_member($1, $2, 'fake', null, null)`, [m, otherIntro])))).toMatch(/forbidden/);
  });

  test('after ending: member page says ended_wait, and send_intro says ended_wait', async () => {
    await db.as(m, (q) => q(`select end_conversation($1)`, [intro]));
    const [{ g }] = await db.as(f, (q) => q<{ g: { relation: string } }>(`select get_member($1) as g`, [m]));
    expect(g.relation).toBe('ended_wait');
    expect(await errorOf(db.as(f, (q) => q(`select send_intro($1, 'Bonjour à nouveau, pouvons-nous reparler ?')`, [m])))).toMatch(/ended_wait/);
  });

  test('opening a long conversation returns the newest 500 messages', async () => {
    await db.query(`update app_settings set value = '10000' where key = 'messages_per_minute'`);
    await db.query(
      `insert into messages (intro_id, sender_id, body, created_at)
       select $1, $2, extensions.pgp_sym_encrypt('msg ' || g, 'clave-de-prueba-1234567890'), now() - (600 - g) * interval '1 second'
         from generate_series(1, 600) g`,
      [intro, f],
    );
    const rows = await read(m);
    expect(rows).toHaveLength(500);
    expect(rows[0].body).toBe('msg 101');
    expect(rows.at(-1)!.body).toBe('msg 600');
  });
});
