-- Fase 3 · Encontrarse: descubrir perfiles, solicitudes de presentación, interés mutuo y contacto oculto.
-- Nadie lee estas tablas directamente: todo pasa por funciones que comprueban quién llama.

-- Contacto (WhatsApp), solo para su dueño ------------------------------------------
create table public.member_contacts (
  user_id uuid primary key references public.accounts (id) on delete cascade,
  whatsapp text check (whatsapp is null or whatsapp ~ '^\+?[0-9]{8,15}$'),
  updated_at timestamptz not null default now()
);
alter table public.member_contacts enable row level security;
create policy contacts_own_read on public.member_contacts for select to authenticated using (user_id = auth.uid());
create policy contacts_own_insert on public.member_contacts for insert to authenticated with check (user_id = auth.uid());
create policy contacts_own_update on public.member_contacts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy contacts_own_delete on public.member_contacts for delete to authenticated using (user_id = auth.uid());
revoke all on public.member_contacts from anon;

-- Solicitudes de presentación ----------------------------------------------------
create type public.intro_status as enum ('pending', 'accepted', 'declined', 'withdrawn');

create table public.intros (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.accounts (id) on delete cascade,
  to_id uuid not null references public.accounts (id) on delete cascade,
  message text not null,
  status public.intro_status not null default 'pending',
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  check (from_id <> to_id)
);
create unique index intros_one_open_per_pair on public.intros (least(from_id, to_id), greatest(from_id, to_id))
  where status in ('pending', 'accepted');
create index intros_to_idx on public.intros (to_id, status);
create index intros_from_idx on public.intros (from_id, status);
alter table public.intros enable row level security;
revoke all on public.intros from anon, authenticated;

-- Ayudas ----------------------------------------------------------------------------
-- Visible = cuenta activa de miembro con perfil aprobado.
create function public.is_visible_member(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.accounts a join public.profiles p on p.user_id = a.id
     where a.id = uid and a.role = 'user' and a.status = 'active' and p.review_status = 'approved'
  )
$$;

-- ¿El texto intenta pasar un teléfono, un enlace o un email?
-- Las cifras árabes (٠-٩ y ۰-۹) cuentan como cifras, y cualquier cosa que no sea letra o cifra
-- entre dos cifras (espacio, coma, guion bajo, asterisco…) se ignora al buscar un número.
create function public.contact_like(t text) returns boolean
language sql immutable set search_path = public as $$
  select regexp_replace(
           translate(coalesce(t, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
           '([0-9])[^[:alnum:]]+(?=[0-9])', '\1', 'g') ~ '[0-9]{6,}'
      or coalesce(t, '') ~* '(https?|www\.|@)'
      or coalesce(t, '') ~* '[[:alnum:]_]+\.(com|ma|net|org|fr|me|io|ly|co)([^[:alnum:]]|$)'
$$;

-- «Sobre mí», «Trabajo» y el nombre visible tampoco pueden llevar un contacto:
-- los ve cualquier miembro antes de que se acepte una presentación.
create or replace function public.profiles_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.is_direct_call() then
    if public.contact_like(new.about) or public.contact_like(new.job) or public.contact_like(new.display_name) then
      raise exception 'contact_in_profile';
    end if;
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

create function public.is_mutual(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.intros i
     where i.status = 'accepted'
       and ((i.from_id = a and i.to_id = b) or (i.from_id = b and i.to_id = a))
  )
$$;

create function public.member_name(uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when p.show_real_name then a.first_name || ' ' || a.last_name else p.display_name end
    from public.profiles p join public.accounts a on a.id = p.user_id where p.user_id = uid
$$;

create function public.age_of(d date) returns int
language sql stable set search_path = public as $$
  select date_part('year', age(current_date, d))::int
$$;

-- ¿Pueden verse estas dos personas? (las dos visibles y de sexo opuesto)
create function public.can_see_each_other(viewer uuid, target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select viewer <> target
     and public.is_visible_member(viewer)
     and public.is_visible_member(target)
     and (select sex from public.profiles where user_id = viewer) <> (select sex from public.profiles where user_id = target)
$$;

-- Descubrir -----------------------------------------------------------------------
create function public.discover_members(p_min_age int default null, p_max_age int default null, p_city uuid default null, p_before timestamptz default null)
returns table (user_id uuid, name text, age int, city_id uuid, main_photo uuid, reviewed_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  my_sex public.sex;
begin
  if not public.is_visible_member(me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select sex into my_sex from public.profiles where profiles.user_id = me;
  return query
    select p.user_id, public.member_name(p.user_id), public.age_of(p.birth_date), a.city_id,
           (select ph.id from public.photos ph where ph.user_id = p.user_id and ph.is_main), p.reviewed_at
      from public.profiles p
      join public.accounts a on a.id = p.user_id
     where p.review_status = 'approved' and a.status = 'active' and a.role = 'user'
       and p.sex <> my_sex and p.user_id <> me
       and (p_min_age is null or public.age_of(p.birth_date) >= p_min_age)
       and (p_max_age is null or public.age_of(p.birth_date) <= p_max_age)
       and (p_city is null or a.city_id = p_city)
       and (p_before is null or p.reviewed_at < p_before)
     order by p.reviewed_at desc nulls last
     limit 20;
end $$;

-- Ver un miembro ----------------------------------------------------------------------
create function public.get_member(target uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  rel text := 'none';
  pending_id uuid;
  mutual boolean;
  result jsonb;
begin
  if not public.can_see_each_other(me, target) then
    raise exception 'not_found';
  end if;
  mutual := public.is_mutual(me, target);
  if mutual then
    rel := 'mutual';
  else
    select id into pending_id from public.intros where status = 'pending' and from_id = me and to_id = target;
    if pending_id is not null then
      rel := 'sent';
    else
      select id into pending_id from public.intros where status = 'pending' and from_id = target and to_id = me;
      if pending_id is not null then
        rel := 'received';
      elsif exists (
        select 1 from public.intros where status = 'declined' and from_id = me and to_id = target
           and answered_at > now() - interval '30 days'
      ) then
        rel := 'declined_wait';
      end if;
    end if;
  end if;
  select jsonb_build_object(
           'user_id', p.user_id, 'name', public.member_name(p.user_id), 'age', public.age_of(p.birth_date), 'city_id', a.city_id,
           'marital_past', p.marital_past, 'children_count', p.children_count, 'wants_children', p.wants_children,
           'willing_to_move', p.willing_to_move, 'practice', p.practice, 'job', p.job, 'about', p.about,
           'photos', case when mutual
             then coalesce((select jsonb_agg(ph.id order by ph.position, ph.created_at) from public.photos ph where ph.user_id = target), '[]'::jsonb)
             else coalesce((select jsonb_agg(ph.id) from public.photos ph where ph.user_id = target and ph.is_main), '[]'::jsonb)
           end,
           'relation', rel,
           'intro_id', pending_id
         )
    into result
    from public.profiles p join public.accounts a on a.id = p.user_id
   where p.user_id = target;
  return result;
end $$;

-- Solicitudes -------------------------------------------------------------------------
create function public.send_intro(target uuid, message text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  msg text := regexp_replace(coalesce(message, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  new_id uuid;
begin
  if not public.can_see_each_other(me, target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(msg) < 20 or char_length(msg) > 300 then
    raise exception 'message_length';
  end if;
  if public.contact_like(msg) then
    raise exception 'message_contact';
  end if;
  if exists (select 1 from public.intros where status = 'pending' and from_id = target and to_id = me) then
    raise exception 'they_asked_you';
  end if;
  if exists (
    select 1 from public.intros
     where status in ('pending', 'accepted')
       and ((from_id = me and to_id = target) or (from_id = target and to_id = me))
  ) then
    raise exception 'already_open';
  end if;
  if exists (
    select 1 from public.intros
     where status = 'declined' and from_id = me and to_id = target and answered_at > now() - interval '30 days'
  ) then
    raise exception 'wait';
  end if;
  if (select count(*) from public.intros where from_id = me and status = 'pending') >= 5 then
    raise exception 'too_many_pending';
  end if;
  insert into public.intros (from_id, to_id, message) values (me, target, msg) returning id into new_id;
  return new_id;
end $$;

create function public.answer_intro(intro uuid, accept boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  i public.intros;
begin
  select * into i from public.intros where id = intro for update;
  if not found or i.to_id <> auth.uid() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if i.status <> 'pending' then
    raise exception 'not_pending';
  end if;
  if accept and not public.can_see_each_other(i.to_id, i.from_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.intros
     set status = case when accept then 'accepted'::public.intro_status else 'declined'::public.intro_status end,
         answered_at = now()
   where id = intro;
end $$;

create function public.withdraw_intro(intro uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  i public.intros;
begin
  select * into i from public.intros where id = intro for update;
  if not found or i.from_id <> auth.uid() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if i.status <> 'pending' then
    raise exception 'not_pending';
  end if;
  update public.intros set status = 'withdrawn', answered_at = now() where id = intro;
end $$;

create function public.my_intros()
returns table (
  id uuid, direction text, status public.intro_status, message text, created_at timestamptz,
  other_id uuid, other_name text, other_age int, other_city uuid, other_main_photo uuid, other_visible boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  -- Un miembro cuyo perfil vuelve a revisión sigue viendo y retirando sus solicitudes.
  if not public.is_active_member(me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select i.id,
           case when i.from_id = me then 'sent' else 'received' end,
           i.status,
           case when i.from_id = me and i.status = 'declined' then null else i.message end,
           i.created_at,
           o.user_id,
           -- De quien ya no está visible (desactivado, expulsado, en revisión) no se muestra nada.
           case when public.is_visible_member(o.user_id) then public.member_name(o.user_id) end,
           case when public.is_visible_member(o.user_id) then public.age_of(o.birth_date) end,
           case when public.is_visible_member(o.user_id) then a.city_id end,
           case when public.is_visible_member(o.user_id) then (select ph.id from public.photos ph where ph.user_id = o.user_id and ph.is_main) end,
           public.is_visible_member(o.user_id)
      from public.intros i
      join public.profiles o on o.user_id = case when i.from_id = me then i.to_id else i.from_id end
      join public.accounts a on a.id = o.user_id
     where (i.from_id = me or i.to_id = me) and i.status <> 'withdrawn'
     order by i.created_at desc;
end $$;

create function public.pending_received_count() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.intros i
   where i.to_id = auth.uid() and i.status = 'pending' and public.is_visible_member(i.from_id)
$$;

-- Quién puede ver una foto (amplía la regla de la fase 2) -------------------------------
create or replace function public.can_view_photo(photo uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.photos p
     where p.id = photo
       and (
         p.user_id = auth.uid()
         or (public.has_permission('review_photos') and public.in_my_scope(p.user_id))
         or (
           public.can_see_each_other(auth.uid(), p.user_id)
           and (p.is_main or public.is_mutual(auth.uid(), p.user_id))
         )
       )
  )
$$;

revoke execute on function
  public.is_visible_member(uuid), public.is_mutual(uuid, uuid), public.member_name(uuid), public.can_see_each_other(uuid, uuid),
  public.discover_members(int, int, uuid, timestamptz), public.get_member(uuid), public.send_intro(uuid, text),
  public.answer_intro(uuid, boolean), public.withdraw_intro(uuid), public.my_intros(), public.pending_received_count(),
  public.contact_like(text), public.age_of(date)
from public, anon;
revoke execute on function public.is_visible_member(uuid), public.is_mutual(uuid, uuid), public.member_name(uuid), public.can_see_each_other(uuid, uuid)
from authenticated;
grant execute on function
  public.discover_members(int, int, uuid, timestamptz), public.get_member(uuid), public.send_intro(uuid, text),
  public.answer_intro(uuid, boolean), public.withdraw_intro(uuid), public.my_intros(), public.pending_received_count(),
  public.contact_like(text), public.age_of(date)
to authenticated;

revoke execute on function public.profiles_guard() from public, anon, authenticated;
