-- Fase 2 · Perfiles, fotos y revisión por el equipo.
-- Reglas clave:
--  * Solo una cuenta activa con rol user tiene perfil y fotos, y solo los suyos.
--  * Las columnas de revisión solo las cambian las funciones del servidor (security definer).
--    Se distingue por current_user: el usuario escribe como `authenticated`; las funciones, como su dueño.
--  * Tras la primera aprobación, sexo y fecha de nacimiento quedan bloqueados.
--  * Cambiar fotos o nombre visible de un perfil aprobado lo devuelve a revisión.

create type public.profile_review as enum ('draft', 'in_review', 'approved', 'returned');
create type public.sex as enum ('male', 'female');
create type public.marital_past as enum ('never', 'divorced', 'widowed');
create type public.yes_no_maybe as enum ('yes', 'no', 'maybe');
create type public.practice as enum ('practising', 'moderate', 'little');

create table public.profiles (
  user_id uuid primary key references public.accounts (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 30),
  show_real_name boolean not null default false,
  sex public.sex not null,
  birth_date date not null check (birth_date > date '1920-01-01' and birth_date <= current_date),
  marital_past public.marital_past,
  children_count smallint check (children_count between 0 and 20),
  wants_children public.yes_no_maybe,
  willing_to_move public.yes_no_maybe,
  practice public.practice,
  job text check (job is null or char_length(job) <= 60),
  about text check (about is null or char_length(about) <= 500),
  consent_at timestamptz,
  review_status public.profile_review not null default 'draft',
  review_note text,
  submitted_at timestamptz,
  reviewed_by uuid,
  reviewed_at timestamptz,
  approved_once boolean not null default false,
  updated_at timestamptz not null default now()
);
create index profiles_review_idx on public.profiles (review_status);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.accounts (id) on delete cascade,
  storage_path text not null unique,
  position smallint not null,
  is_main boolean not null default false,
  created_at timestamptz not null default now()
);
create index photos_user_idx on public.photos (user_id, position);
create unique index photos_one_main on public.photos (user_id) where is_main;

-- ¿La petición viene directamente de un usuario (y no de una función del servidor)?
create function public.is_direct_call() returns boolean
language sql stable set search_path = public as $$
  select current_user in ('authenticated', 'anon')
$$;

create function public.is_active_member(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.accounts where id = uid and role = 'user' and status = 'active')
$$;

-- Guardián de perfiles ---------------------------------------------------------
create function public.profiles_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.is_direct_call() then
    if tg_op = 'INSERT' then
      new.review_status := 'draft';
      new.review_note := null;
      new.submitted_at := null;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.approved_once := false;
      new.consent_at := null;
    else
      new.user_id := old.user_id;
      new.review_status := old.review_status;
      new.review_note := old.review_note;
      new.submitted_at := old.submitted_at;
      new.reviewed_by := old.reviewed_by;
      new.reviewed_at := old.reviewed_at;
      new.approved_once := old.approved_once;
      new.consent_at := old.consent_at;
      if old.approved_once and (new.sex is distinct from old.sex or new.birth_date is distinct from old.birth_date) then
        raise exception 'locked_field';
      end if;
      if old.review_status = 'approved' and new.display_name is distinct from old.display_name then
        new.review_status := 'in_review';
        new.submitted_at := now();
      end if;
      -- Lo que el equipo está revisando no puede cambiar a sus espaldas: hay que volver a enviarlo.
      if old.review_status = 'in_review' and (
        new.display_name is distinct from old.display_name
        or new.sex is distinct from old.sex
        or new.birth_date is distinct from old.birth_date
      ) then
        new.review_status := 'draft';
      end if;
    end if;
  end if;
  new.display_name := btrim(new.display_name);
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_guard before insert or update on public.profiles
  for each row execute function public.profiles_guard();

-- Guardián de fotos -------------------------------------------------------------
create function public.photos_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.photos where user_id = new.user_id) >= 8 then
      raise exception 'too_many_photos';
    end if;
    -- Un usuario solo puede apuntar a archivos de su propia carpeta.
    if public.is_direct_call() and new.storage_path not like new.user_id::text || '/%' then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' and public.is_direct_call() then
    new.user_id := old.user_id;
    new.storage_path := old.storage_path;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;

create trigger photos_guard before insert or update on public.photos
  for each row execute function public.photos_guard();

-- Añadir o quitar fotos:
--  * de un perfil aprobado lo devuelve a revisión (o a borrador si quedan menos de 5);
--  * de un perfil en revisión lo devuelve a borrador: el equipo no aprueba fotos que no ha visto.
create function public.photos_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  owner uuid := coalesce(new.user_id, old.user_id);
  n int := (select count(*) from public.photos where user_id = owner);
begin
  update public.profiles
     set review_status = case when review_status = 'approved' and n >= 5 then 'in_review'::public.profile_review else 'draft'::public.profile_review end,
         submitted_at = case when review_status = 'approved' and n >= 5 then now() else submitted_at end
   where user_id = owner and review_status in ('approved', 'in_review');
  return null;
end $$;

create trigger photos_changed after insert or delete on public.photos
  for each row execute function public.photos_changed();

-- RLS ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.photos enable row level security;

create policy profiles_own_read on public.profiles for select to authenticated using (user_id = auth.uid());
create policy profiles_own_insert on public.profiles for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_member(auth.uid()));
create policy profiles_own_update on public.profiles for update to authenticated
  using (user_id = auth.uid() and public.is_active_member(auth.uid()))
  with check (user_id = auth.uid());

create policy photos_own_read on public.photos for select to authenticated using (user_id = auth.uid());
create policy photos_own_insert on public.photos for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_member(auth.uid()));
create policy photos_own_update on public.photos for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy photos_own_delete on public.photos for delete to authenticated using (user_id = auth.uid());

revoke all on public.profiles, public.photos from anon;

-- Funciones -----------------------------------------------------------------------
create function public.submit_profile() returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  p public.profiles;
  n int;
begin
  if not public.is_active_member(me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into p from public.profiles where user_id = me;
  if not found then
    raise exception 'profile_required';
  end if;
  if p.review_status = 'approved' then
    return;
  end if;
  if p.birth_date > (current_date - interval '18 years')::date then
    raise exception 'too_young';
  end if;
  select count(*) into n from public.photos where user_id = me;
  if n < 5 or n > 8 then
    raise exception 'photos_required';
  end if;
  if not exists (select 1 from public.photos where user_id = me and is_main) then
    update public.photos set is_main = true
     where id = (select id from public.photos where user_id = me order by position, created_at limit 1);
  end if;
  update public.profiles
     set review_status = 'in_review', review_note = null, submitted_at = now(), consent_at = coalesce(consent_at, now())
   where user_id = me;
end $$;

create function public.staff_review_queue()
returns table (user_id uuid, display_name text, first_name text, last_name text, city_id uuid, submitted_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_permission('review_photos');
  return query
    select p.user_id, p.display_name, a.first_name, a.last_name, a.city_id, p.submitted_at
      from public.profiles p
      join public.accounts a on a.id = p.user_id
     where p.review_status = 'in_review' and public.in_my_scope(p.user_id)
     order by p.submitted_at nulls last;
end $$;

create function public.staff_get_profile(target uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  result jsonb;
begin
  perform public.require_permission('review_photos');
  if not public.in_my_scope(target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select to_jsonb(p)
         || jsonb_build_object(
              'first_name', a.first_name, 'last_name', a.last_name, 'city_id', a.city_id,
              'email', (select email from auth.users where id = target),
              'photos', coalesce((select jsonb_agg(ph.id order by ph.position, ph.created_at) from public.photos ph where ph.user_id = target), '[]'::jsonb),
              'main_photo', (select ph.id from public.photos ph where ph.user_id = target and ph.is_main)
            )
    into result
    from public.profiles p
    join public.accounts a on a.id = p.user_id
   where p.user_id = target;
  if result is null then
    raise exception 'not_found';
  end if;
  return result;
end $$;

create function public.review_profile(target uuid, approve boolean, note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_permission('review_photos');
  if not public.in_my_scope(target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where user_id = target and review_status = 'in_review') then
    raise exception 'not_in_review';
  end if;
  if approve then
    if (select count(*) from public.photos where user_id = target) not between 5 and 8 then
      raise exception 'photos_required';
    end if;
    update public.profiles
       set review_status = 'approved', approved_once = true, review_note = null,
           reviewed_by = auth.uid(), reviewed_at = now()
     where user_id = target;
  else
    if char_length(btrim(coalesce(note, ''))) < 3 then
      raise exception 'note_required';
    end if;
    update public.profiles
       set review_status = 'returned', review_note = btrim(note), reviewed_by = auth.uid(), reviewed_at = now()
     where user_id = target;
  end if;
  perform public.log_action('review_profile', target, jsonb_build_object('approve', approve));
end $$;

create function public.can_view_photo(photo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.photos p
     where p.id = photo
       and (
         p.user_id = auth.uid()
         or (public.has_permission('review_photos') and public.in_my_scope(p.user_id))
       )
  )
$$;

-- La lista de miembros muestra el estado del perfil.
create or replace function public.staff_list_accounts(p_status public.account_status default null, p_search text default null)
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
    select a.id, u.email::text, a.first_name, a.last_name, a.city_id, a.status, a.created_at, p.review_status::text
      from public.accounts a
      join auth.users u on u.id = a.id
      left join public.profiles p on p.user_id = a.id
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

revoke execute on function
  public.submit_profile(), public.staff_review_queue(), public.staff_get_profile(uuid),
  public.review_profile(uuid, boolean, text), public.can_view_photo(uuid), public.is_active_member(uuid)
from public, anon;
grant execute on function
  public.submit_profile(), public.staff_review_queue(), public.staff_get_profile(uuid),
  public.review_profile(uuid, boolean, text), public.can_view_photo(uuid), public.is_active_member(uuid)
to authenticated;
revoke execute on function public.photos_changed(), public.profiles_guard(), public.photos_guard() from public, anon, authenticated;

-- Almacén privado de fotos (solo existe en Supabase, no en las pruebas).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;
  end if;
end $$;
