-- Fase 2 · Nombre y apellido reales, obligatorios en el registro (para identificar a la persona en el centro).
-- Solo los ve el equipo de su ámbito; el usuario no los puede cambiar tras registrarse (los corrige el equipo).

alter table public.accounts
  add column first_name text,
  add column last_name text;

-- Quita espacios al principio y al final y junta los espacios repetidos.
create function public.clean_name(t text) returns text
language sql immutable set search_path = public as $$
  select nullif(regexp_replace(btrim(coalesce(t, '')), '\s+', ' ', 'g'), '')
$$;

create function public.valid_name(t text) returns boolean
language sql immutable set search_path = public as $$
  select public.clean_name(t) is not null and char_length(public.clean_name(t)) between 2 and 40
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  city uuid;
  is_staff_invite boolean := coalesce((new.raw_app_meta_data ->> 'staff_invite')::boolean, false);
  fname text := public.clean_name(new.raw_user_meta_data ->> 'first_name');
  lname text := public.clean_name(new.raw_user_meta_data ->> 'last_name');
begin
  if exists (select 1 from public.banned_emails where email_hash = public.email_hash(new.email)) then
    raise exception 'banned';
  end if;
  begin
    city := (new.raw_user_meta_data ->> 'city_id')::uuid;
  exception when invalid_text_representation then
    city := null;
  end;
  if not is_staff_invite and (city is null or not exists (select 1 from public.cities where id = city and active)) then
    raise exception 'city_required';
  end if;
  if not is_staff_invite and not (public.valid_name(fname) and public.valid_name(lname)) then
    raise exception 'names_required';
  end if;
  insert into public.accounts (id, role, city_id, status, first_name, last_name)
  values (
    new.id, 'user', case when is_staff_invite then null else city end, 'pending',
    case when is_staff_invite then null else fname end,
    case when is_staff_invite then null else lname end
  );
  return new;
end $$;

-- Cuentas que ya existían antes de esta fase.
update public.accounts set first_name = 'Test', last_name = 'Zawaj'
 where role = 'user' and first_name is null;

-- El equipo corrige nombres mal escritos.
create function public.staff_set_names(target uuid, p_first text, p_last text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_permission('toggle_users');
  if not public.in_my_scope(target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not (public.valid_name(p_first) and public.valid_name(p_last)) then
    raise exception 'names_required';
  end if;
  update public.accounts set first_name = public.clean_name(p_first), last_name = public.clean_name(p_last)
   where id = target;
  perform public.log_action('set_names', target, '{}'::jsonb);
end $$;

-- La lista de miembros devuelve los nombres y busca también por ellos.
drop function public.staff_list_accounts(public.account_status, text);
create function public.staff_list_accounts(p_status public.account_status default null, p_search text default null)
returns table (
  id uuid, email text, first_name text, last_name text, city_id uuid,
  status public.account_status, created_at timestamptz, profile_status text
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select a.id, u.email::text, a.first_name, a.last_name, a.city_id, a.status, a.created_at, null::text
      from public.accounts a
      join auth.users u on u.id = a.id
     where public.in_my_scope(a.id)
       and (p_status is null or a.status = p_status)
       and (
         p_search is null
         or u.email ilike '%' || p_search || '%'
         or a.first_name ilike '%' || p_search || '%'
         or a.last_name ilike '%' || p_search || '%'
       )
     order by a.created_at desc;
end $$;

-- Al encontrar por email una cuenta pendiente de otro centro, el equipo también ve su nombre.
drop function public.staff_find_pending_by_email(text);
create function public.staff_find_pending_by_email(p_email text)
returns table (id uuid, email text, first_name text, last_name text, city_id uuid, status public.account_status, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_permission('generate_codes');
  return query
    select a.id, u.email::text, a.first_name, a.last_name, a.city_id, a.status, a.created_at
      from public.accounts a join auth.users u on u.id = a.id
     where a.role = 'user' and a.status = 'pending'
       and lower(u.email) = lower(trim(coalesce(p_email, '')));
end $$;
revoke execute on function public.staff_find_pending_by_email(text) from public, anon;
grant execute on function public.staff_find_pending_by_email(text) to authenticated;

revoke execute on function public.staff_list_accounts(public.account_status, text) from public, anon;
revoke execute on function public.staff_set_names(uuid, text, text) from public, anon;
revoke execute on function public.clean_name(text), public.valid_name(text) from anon;
grant execute on function public.staff_list_accounts(public.account_status, text), public.staff_set_names(uuid, text, text)
  to authenticated;
