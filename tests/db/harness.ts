import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const MIGRATIONS = path.resolve(__dirname, '../../supabase/migrations');

// Minimal stand-in for the parts of Supabase that the migrations rely on.
const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
create extension pgcrypto with schema extensions;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  created_at timestamptz not null default now(),
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  raw_app_meta_data jsonb not null default '{}'::jsonb
);
create table auth.mfa_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  status text not null
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create function auth.role() returns text language sql stable as $$
  select nullif(current_setting('request.jwt.claim.role', true), '')
$$;
grant usage on schema public, auth, extensions to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

export type Db = Awaited<ReturnType<typeof newDb>>;

export async function newDb() {
  const pg = await PGlite.create({ extensions: { pgcrypto } });
  await pg.exec(SUPABASE_STUB);
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    await pg.exec(readFileSync(path.join(MIGRATIONS, file), 'utf8'));
  }

  /** Run `fn` as a signed-in user (or as anon when userId is null), with RLS enforced. */
  async function as<T>(
    userId: string | null,
    fn: (q: typeof query) => Promise<T>,
    opts: { aal?: 'aal1' | 'aal2' } = {},
  ): Promise<T> {
    const role = userId ? 'authenticated' : 'anon';
    const claims = JSON.stringify({ sub: userId ?? undefined, role, aal: opts.aal ?? 'aal2' });
    await pg.exec(
      `set request.jwt.claim.sub = '${userId ?? ''}'; set request.jwt.claim.role = '${role}'; set request.jwt.claims = '${claims}'; set role ${role};`,
    );
    try {
      return await fn(query);
    } finally {
      await pg.exec(`reset role; reset request.jwt.claim.sub; reset request.jwt.claim.role; reset request.jwt.claims;`);
    }
  }

  /** Run `fn` as the Supabase service role (server-side code with the service key). */
  async function asService<T>(fn: (q: typeof query) => Promise<T>): Promise<T> {
    await pg.exec(`set request.jwt.claim.role = 'service_role'; set role service_role;`);
    try {
      return await fn(query);
    } finally {
      await pg.exec(`reset role; reset request.jwt.claim.role;`);
    }
  }

  async function query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
    const res = await pg.query<R>(sql, params);
    return res.rows;
  }

  async function seedCity(name: string): Promise<string> {
    const rows = await query<{ id: string }>(
      `insert into public.cities (name_ar, name_fr, name_en) values ($1, $1, $1) returning id`,
      [name],
    );
    return rows[0].id;
  }

  async function seedAccount(opts: {
    role?: 'user' | 'coadmin' | 'admin' | 'super_admin';
    cityId?: string | null;
    status?: 'pending' | 'active' | 'deactivated';
    email?: string;
    createdAt?: string;
  }): Promise<string> {
    const id = randomUUID();
    await pg.exec(`set session_replication_role = replica;`); // skip triggers while seeding
    try {
      await query(`insert into auth.users (id, email, created_at) values ($1, $2, coalesce($3::timestamptz, now()))`, [
        id,
        opts.email ?? `${id}@test.local`,
        opts.createdAt ?? null,
      ]);
      await query(
        `insert into public.accounts (id, role, city_id, status, created_at) values ($1, $2, $3, $4, coalesce($5::timestamptz, now()))`,
        [id, opts.role ?? 'user', opts.cityId ?? null, opts.status ?? 'active', opts.createdAt ?? null],
      );
    } finally {
      await pg.exec(`set session_replication_role = origin;`);
    }
    return id;
  }

  return { pg, query, as, asService, seedCity, seedAccount };
}
