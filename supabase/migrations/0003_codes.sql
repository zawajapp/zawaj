-- Zawaj · 0003 · códigos de activación, listado y estado de usuarios

create table public.activation_codes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  city_id uuid references public.cities (id),
  code_hash text not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz
);
create index activation_codes_account_idx on public.activation_codes (account_id);

create table public.redeem_attempts (
  account_id uuid not null references public.accounts (id) on delete cascade,
  attempted_at timestamptz not null default now()
);
create index redeem_attempts_idx on public.redeem_attempts (account_id, attempted_at);

-- Sin políticas: nadie lee ni escribe directamente; solo las funciones.
alter table public.activation_codes enable row level security;
alter table public.redeem_attempts enable row level security;

-- ¿Puede quien llama gestionar a este usuario? (alcance por ciudad)
create function public.in_my_scope(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.accounts a
    where a.id = target and a.role = 'user'
      and (
        public.my_role() in ('admin', 'super_admin')
        or (public.my_role() = 'coadmin' and a.city_id = public.my_city())
      )
  )
$$;

create function public.normalize_code(code text) returns text
language sql immutable as $$
  select upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create function public.generate_activation_code(target uuid, fix_city boolean default false)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  raw text := '';
  acc public.accounts%rowtype;
  i int;
begin
  perform public.require_permission('generate_codes');
  select * into acc from public.accounts where id = target;
  if acc.id is null or acc.role <> 'user' or acc.status <> 'pending' then
    raise exception 'not_pending';
  end if;
  if public.my_role() = 'coadmin' and acc.city_id is distinct from public.my_city() then
    if not fix_city then
      raise exception 'other_city';
    end if;
    update public.accounts set city_id = public.my_city() where id = target;
    acc.city_id := public.my_city();
  end if;

  for i in 0..7 loop
    raw := raw || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;

  update public.activation_codes set revoked_at = now()
   where account_id = target and used_at is null and revoked_at is null;

  insert into public.activation_codes (account_id, city_id, code_hash, created_by, expires_at)
  values (target, acc.city_id, extensions.crypt(raw, extensions.gen_salt('bf')), auth.uid(), now() + interval '7 days');

  perform public.log_action('generate_activation_code', target, '{}'::jsonb);
  return substr(raw, 1, 4) || '-' || substr(raw, 5, 4);
end $$;

create function public.redeem_activation_code(code text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare
  me uuid := auth.uid();
  normalized text := public.normalize_code(code);
  match_id uuid;
begin
  if me is null or not exists (select 1 from public.accounts where id = me and status = 'pending' and role = 'user') then
    return false;
  end if;
  if (select count(*) from public.redeem_attempts
       where account_id = me and attempted_at > now() - interval '1 hour') >= 5 then
    raise exception 'too_many_attempts';
  end if;

  select id into match_id from public.activation_codes
   where account_id = me and used_at is null and revoked_at is null and expires_at > now()
     and code_hash = extensions.crypt(normalized, code_hash)
   limit 1;

  if match_id is null then
    insert into public.redeem_attempts (account_id) values (me);
    return false;
  end if;

  update public.activation_codes set used_at = now() where id = match_id;
  update public.accounts set status = 'active', activated_at = now() where id = me;
  delete from public.redeem_attempts where account_id = me;
  perform public.log_action('redeem_activation_code', me, '{}'::jsonb);
  return true;
end $$;

create function public.staff_list_accounts(p_status public.account_status default null, p_search text default null)
returns table (id uuid, email text, city_id uuid, status public.account_status, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select a.id, u.email::text, a.city_id, a.status, a.created_at
      from public.accounts a
      join auth.users u on u.id = a.id
     where public.in_my_scope(a.id)
       and (p_status is null or a.status = p_status)
       and (p_search is null or u.email ilike '%' || p_search || '%')
     order by a.created_at desc;
end $$;

create function public.set_user_status(target uuid, s public.account_status)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.require_permission('toggle_users');
  if not public.in_my_scope(target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if s not in ('active', 'deactivated')
     or (select status from public.accounts where id = target) not in ('active', 'deactivated') then
    raise exception 'invalid_status';
  end if;
  update public.accounts set status = s where id = target;
  perform public.log_action('set_user_status', target, jsonb_build_object('status', s));
end $$;
