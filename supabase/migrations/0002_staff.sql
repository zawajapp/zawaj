-- Zawaj · 0002 · permisos por rol y gestión del staff

create type public.app_permission as enum (
  'generate_codes', 'toggle_users', 'review_photos', 'view_reports',
  'mark_marriages', 'manage_coadmins', 'manage_admins'
);

create table public.role_permissions (
  role public.app_role not null check (role in ('coadmin', 'admin')),
  permission public.app_permission not null,
  enabled boolean not null default false,
  primary key (role, permission)
);
alter table public.role_permissions enable row level security;
create policy role_permissions_read on public.role_permissions
  for select to authenticated using (public.is_staff());

insert into public.role_permissions (role, permission, enabled)
select 'coadmin'::public.app_role, p, p in ('generate_codes', 'toggle_users', 'review_photos', 'view_reports', 'mark_marriages')
from unnest(enum_range(null::public.app_permission)) as p
union all
select 'admin'::public.app_role, p, true
from unnest(enum_range(null::public.app_permission)) as p;

-- Un solo super_admin.
create unique index one_super_admin on public.accounts ((true)) where role = 'super_admin';

create function public.has_permission(p public.app_permission) returns boolean
language sql stable security definer set search_path = public as $$
  select case
    when public.my_role() = 'super_admin' then true
    else coalesce((
      select rp.enabled from public.role_permissions rp
      where rp.role = public.my_role() and rp.permission = p
    ), false)
  end
$$;

create function public.require_permission(p public.app_permission) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission(p) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;

create function public.set_role_permission(r public.app_role, p public.app_permission, on_ boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if r not in ('coadmin', 'admin') then
    raise exception 'invalid_role';
  end if;
  update public.role_permissions set enabled = on_ where role = r and permission = p;
  perform public.log_action('set_role_permission', null,
    jsonb_build_object('role', r, 'permission', p, 'enabled', on_));
end $$;

create function public.assign_staff_role(target uuid, r public.app_role, city uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  current_target_role public.app_role;
begin
  select role into current_target_role from public.accounts where id = target;
  if current_target_role is null then
    raise exception 'not_found';
  end if;
  if current_target_role = 'super_admin' or r in ('super_admin', 'user') then
    raise exception 'invalid_role';
  end if;
  if current_target_role = 'admin' or r = 'admin' then
    perform public.require_permission('manage_admins');
  end if;
  if r = 'coadmin' then
    perform public.require_permission('manage_coadmins');
    if city is null then
      raise exception 'city_required';
    end if;
  end if;
  update public.accounts
     set role = r,
         city_id = case when r = 'coadmin' then city else null end,
         status = 'active',
         activated_at = coalesce(activated_at, now())
   where id = target;
  perform public.log_action('assign_staff_role', target, jsonb_build_object('role', r));
end $$;

create function public.remove_staff(target uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  target_role public.app_role;
begin
  select role into target_role from public.accounts where id = target;
  if target_role = 'super_admin' then
    raise exception 'super_admin_protected';
  elsif target_role = 'admin' then
    perform public.require_permission('manage_admins');
  elsif target_role = 'coadmin' then
    perform public.require_permission('manage_coadmins');
  else
    raise exception 'not_staff';
  end if;
  update public.accounts set role = 'user', city_id = null, status = 'deactivated' where id = target;
  perform public.log_action('remove_staff', target, '{}'::jsonb);
end $$;

-- El super_admin no se puede degradar, desactivar ni borrar por ningún camino.
create function public.protect_super_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.role = 'super_admin' then
      raise exception 'super_admin_protected';
    end if;
    return old;
  end if;
  if old.role = 'super_admin' and (new.role <> 'super_admin' or new.status <> 'active') then
    raise exception 'super_admin_protected';
  end if;
  return new;
end $$;

create trigger accounts_protect_super_admin
  before update or delete on public.accounts
  for each row execute function public.protect_super_admin();

create function public.protect_super_admin_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.accounts where id = old.id and role = 'super_admin') then
    raise exception 'super_admin_protected';
  end if;
  return old;
end $$;

create trigger auth_users_protect_super_admin
  before delete on auth.users
  for each row execute function public.protect_super_admin_auth_user();
