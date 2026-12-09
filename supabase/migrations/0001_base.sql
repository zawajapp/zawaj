-- Zawaj · 0001 · tipos, tablas base, RLS por ciudad
create extension if not exists pgcrypto with schema extensions;

create type public.app_role as enum ('user', 'coadmin', 'admin', 'super_admin');
create type public.account_status as enum ('pending', 'active', 'deactivated');

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_fr text not null,
  name_en text not null,
  center_info_ar text not null default '',
  center_info_fr text not null default '',
  center_info_en text not null default '',
  active boolean not null default true
);

create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'user',
  city_id uuid references public.cities (id),
  status public.account_status not null default 'pending',
  created_at timestamptz not null default now(),
  activated_at timestamptz
);
create index accounts_city_idx on public.accounts (city_id) where role = 'user';

-- Registro de acciones del staff. `details` nunca lleva emails ni nombres.
create table public.audit_log (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Ayudantes: leen la cuenta de quien llama, saltándose RLS.
create function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.accounts where id = auth.uid()
$$;

create function public.my_city() returns uuid
language sql stable security definer set search_path = public as $$
  select city_id from public.accounts where id = auth.uid()
$$;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('coadmin', 'admin', 'super_admin'), false)
$$;

create function public.log_action(p_action text, p_target uuid, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.audit_log (actor_id, action, target_id, details)
  values (auth.uid(), p_action, p_target, coalesce(p_details, '{}'::jsonb))
$$;
revoke execute on function public.log_action(text, uuid, jsonb) from public, anon, authenticated;

-- RLS: todo cerrado salvo lo que se abre aquí. Las escrituras van por funciones.
alter table public.cities enable row level security;
alter table public.accounts enable row level security;
alter table public.audit_log enable row level security;

create policy cities_read on public.cities
  for select to anon, authenticated using (active or public.is_staff());

create policy accounts_read_self on public.accounts
  for select to authenticated using (id = auth.uid());

create policy accounts_read_coadmin on public.accounts
  for select to authenticated using (
    public.my_role() = 'coadmin' and role = 'user' and city_id = public.my_city()
  );

create policy accounts_read_admin on public.accounts
  for select to authenticated using (public.my_role() in ('admin', 'super_admin'));

create policy audit_read_admin on public.audit_log
  for select to authenticated using (public.my_role() in ('admin', 'super_admin'));
