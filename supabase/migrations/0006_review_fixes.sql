-- Zawaj · 0006 · correcciones de la revisión final

-- 1. El segundo factor también en la base de datos: un miembro del staff que
--    no ha pasado el TOTP (aal1) no tiene ningún rol de staff para las reglas.
--    Su propia fila sigue legible (accounts_read_self) para saber a dónde ir.
create or replace function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select case
    when a.role <> 'user' and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then null
    else a.role
  end
  from public.accounts a where a.id = auth.uid()
$$;

-- 2. Búsqueda exacta por email de una cuenta pendiente de cualquier ciudad,
--    para que el CoAdmin pueda corregir la ciudad de quien tiene delante.
create function public.staff_find_pending_by_email(p_email text)
returns table (id uuid, email text, city_id uuid, status public.account_status, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_permission('generate_codes');
  return query
    select a.id, u.email::text, a.city_id, a.status, a.created_at
      from public.accounts a join auth.users u on u.id = a.id
     where a.role = 'user' and a.status = 'pending'
       and lower(u.email) = lower(trim(coalesce(p_email, '')));
end $$;

-- 3. Una cuenta expulsada no se puede reactivar.
create or replace function public.set_user_status(target uuid, s public.account_status)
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
  if s = 'active' and exists (
    select 1 from public.banned_emails b join auth.users u on b.email_hash = public.email_hash(u.email) where u.id = target
  ) then
    raise exception 'banned';
  end if;
  update public.accounts set status = s where id = target;
  perform public.log_action('set_user_status', target, jsonb_build_object('status', s));
end $$;
