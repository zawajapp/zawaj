-- Zawaj · 0004 · registro, expulsados y purga de pendientes

create table public.banned_emails (
  email_hash text primary key,
  created_at timestamptz not null default now()
);
alter table public.banned_emails enable row level security; -- sin políticas

create function public.email_hash(e text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(lower(trim(coalesce(e, ''))), 'sha256'), 'hex')
$$;

-- Cada usuario nuevo de auth recibe su cuenta: siempre 'user' y 'pending'.
-- Las invitaciones de staff (app_metadata.staff_invite, solo asignable con la
-- clave de servicio) no necesitan ciudad; su rol lo pone assign_staff_role.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  city uuid;
  is_staff_invite boolean := coalesce((new.raw_app_meta_data ->> 'staff_invite')::boolean, false);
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
  insert into public.accounts (id, role, city_id, status)
  values (new.id, 'user', case when is_staff_invite then null else city end, 'pending');
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.ban_account(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_permission('toggle_users');
  if not public.in_my_scope(target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.banned_emails (email_hash)
  select public.email_hash(email) from auth.users where id = target
  on conflict do nothing;
  update public.accounts set status = 'deactivated' where id = target;
  perform public.log_action('ban_account', target, '{}'::jsonb);
end $$;

create function public.stale_pending_accounts() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from public.accounts
   where status = 'pending' and role = 'user' and created_at < now() - interval '30 days'
$$;
revoke execute on function public.stale_pending_accounts() from public, anon, authenticated;
grant execute on function public.stale_pending_accounts() to service_role;
