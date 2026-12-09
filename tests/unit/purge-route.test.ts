import { afterEach, expect, test } from 'vitest';
import { GET } from '@/app/api/cron/purge/route';

const call = (auth?: string) =>
  GET(new Request('http://localhost/api/cron/purge', { headers: auth ? { authorization: auth } : {} }));

afterEach(() => {
  delete process.env.CRON_SECRET;
});

test('sin cabecera → 401', async () => {
  process.env.CRON_SECRET = 's3cret';
  expect((await call()).status).toBe(401);
});

test('con un secreto incorrecto → 401', async () => {
  process.env.CRON_SECRET = 's3cret';
  expect((await call('Bearer nope')).status).toBe(401);
});

test('sin CRON_SECRET configurado nunca se ejecuta', async () => {
  expect((await call('Bearer undefined')).status).toBe(401);
});
