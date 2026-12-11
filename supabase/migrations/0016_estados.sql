-- Fase 5 · Estados (requiere 0015_married_status): inactividad, «conociendo a alguien», bodas,
-- borrado de cuenta que conserva solo las denuncias y la cifra de bodas.

-- Inactividad ---------------------------------------------------------------------------
-- Las cuentas existentes cuentan desde el despliegue: nadie desaparece ese día.
alter table public.accounts add column last_seen_at timestamptz not null default now();
insert into public.app_settings (key, value) values ('inactive_days', '30') on conflict (key) do nothing;

-- Cada visita a la zona de miembros; como mucho una escritura por hora.
create function public.touch_seen() returns void
language sql security definer set search_path = public as $$
  update public.accounts set last_seen_at = now()
   where id = auth.uid() and last_seen_at < now() - interval '1 hour'
$$;

create function public.is_recent(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.accounts
     where id = uid and last_seen_at > now() - make_interval(days => coalesce(public.setting_int('inactive_days'), 30))
  )
$$;

-- Conociendo a alguien: la conversación elegida. Se borra sola si se borra esa conversación.
alter table public.profiles add column dating_intro uuid references public.intros (id) on delete set null;

create function public.is_dating(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where user_id = uid and dating_intro is not null)
$$;

-- Descubrir: solo miembros que han entrado en el plazo.
drop function public.discover_members(int, int, uuid, timestamptz);
create function public.discover_members(p_min_age int default null, p_max_age int default null, p_city uuid default null, p_before timestamptz default null)
returns table (user_id uuid, name text, age int, city_id uuid, main_photo uuid, reviewed_at timestamptz, dating boolean)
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
           (select ph.id from public.photos ph where ph.user_id = p.user_id and ph.is_main), p.reviewed_at,
           p.dating_intro is not null
      from public.profiles p
      join public.accounts a on a.id = p.user_id
     where p.review_status = 'approved' and a.status = 'active' and a.role = 'user'
       and a.last_seen_at > now() - make_interval(days => coalesce(public.setting_int('inactive_days'), 30))
       and p.sex <> my_sex and p.user_id <> me
       and (p_min_age is null or public.age_of(p.birth_date) >= p_min_age)
       and (p_max_age is null or public.age_of(p.birth_date) <= p_max_age)
       and (p_city is null or a.city_id = p_city)
       and (p_before is null or p.reviewed_at < p_before)
     order by p.reviewed_at desc nulls last
     limit 20;
end $$;

-- Ver un miembro: un inactivo solo lo ve quien ya tiene interés mutuo con él.
create or replace function public.get_member(target uuid) returns jsonb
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
  -- Un inactivo sigue visible para quien ya tiene algo con él: interés mutuo o una solicitud pendiente.
  if not mutual and not public.is_recent(target) and not exists (
    select 1 from public.intros where status = 'pending'
       and ((from_id = me and to_id = target) or (from_id = target and to_id = me))
  ) then
    raise exception 'not_found';
  end if;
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
        select 1 from public.intros where status = 'ended'
           and ((from_id = me and to_id = target) or (from_id = target and to_id = me))
           and answered_at > now() - make_interval(hours => coalesce(public.setting_int('end_wait_hours'), 24))
      ) then
        rel := 'ended_wait';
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
           'intro_id', pending_id,
           'dating', p.dating_intro is not null,
           'me_dating', public.is_dating(me),
           'conversation_id', case when mutual then (
             select id from public.intros where status = 'accepted'
                and ((from_id = me and to_id = target) or (from_id = target and to_id = me)) limit 1
           ) end
         )
    into result
    from public.profiles p join public.accounts a on a.id = p.user_id
   where p.user_id = target;
  return result;
end $$;

-- Enviar solicitud: no a quien lleva el plazo sin entrar.
create or replace function public.send_intro(target uuid, message text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  msg text := regexp_replace(coalesce(message, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  new_id uuid;
begin
  if not public.can_see_each_other(me, target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.is_recent(target) then
    raise exception 'unavailable';
  end if;
  if public.is_dating(me) then
    raise exception 'you_dating';
  end if;
  if public.is_dating(target) then
    raise exception 'dating';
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
  if exists (
    select 1 from public.intros
     where status = 'ended'
       and ((from_id = me and to_id = target) or (from_id = target and to_id = me))
       and answered_at > now() - make_interval(hours => coalesce(public.setting_int('end_wait_hours'), 24))
  ) then
    raise exception 'ended_wait';
  end if;
  if (select count(*) from public.intros where from_id = me and status = 'pending') >= 5 then
    raise exception 'too_many_pending';
  end if;
  insert into public.intros (from_id, to_id, message) values (me, target, msg) returning id into new_id;
  return new_id;
end $$;

-- Aceptar: no mientras uno de los dos está conociendo a alguien. Rechazar, siempre.
create or replace function public.answer_intro(intro uuid, accept boolean) returns void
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
  if accept and public.is_dating(i.to_id) then
    raise exception 'you_dating';
  end if;
  if accept and public.is_dating(i.from_id) then
    raise exception 'dating';
  end if;
  update public.intros
     set status = case when accept then 'accepted'::public.intro_status else 'declined'::public.intro_status end,
         answered_at = now()
   where id = intro;
end $$;

-- Abierta = aceptada, los dos visibles y ninguno está conociendo a otra persona.
create or replace function public.is_open_chat(intro uuid, me uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.intros i
     where i.id = intro and i.status = 'accepted' and (i.from_id = me or i.to_id = me)
       and public.is_visible_member(i.from_id) and public.is_visible_member(i.to_id)
       and not exists (
         select 1 from public.profiles p
          where p.user_id in (i.from_id, i.to_id) and p.dating_intro is not null and p.dating_intro <> i.id
       )
  )
$$;

create or replace function public.conversation_state(intro uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  other uuid;
  i_shared boolean;
  they_shared boolean;
  is_open boolean;
  result jsonb;
begin
  if not public.is_active_member(me) or not public.is_participant(intro, me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  other := public.other_of(intro, me);
  is_open := public.is_open_chat(intro, me);
  i_shared := exists (select 1 from public.contact_shares where intro_id = intro and user_id = me);
  they_shared := exists (select 1 from public.contact_shares where intro_id = intro and user_id = other);
  result := jsonb_build_object(
    'other_id', other,
    'other_name', case when public.is_visible_member(other) then public.member_name(other) end,
    'other_main_photo', case when public.is_visible_member(other) then (select id from public.photos where user_id = other and is_main) end,
    'status', (select status from public.intros where id = intro),
    'ended_by_me', (select ended_by = me from public.intros where id = intro),
    'open', is_open,
    -- Congelada por «conociendo a alguien», sin decir quién: el aviso es el mismo para los dos.
    'paused', not is_open
       and (select status from public.intros where id = intro) = 'accepted'
       and public.is_visible_member(me) and public.is_visible_member(other),
    'i_dating_here', exists (select 1 from public.profiles where user_id = me and dating_intro = intro),
    'i_shared', i_shared,
    'they_shared', they_shared,
    'my_whatsapp_set', exists (select 1 from public.member_contacts where user_id = me and whatsapp is not null)
  );
  if is_open and i_shared and they_shared then
    result := result || jsonb_build_object('other_whatsapp', (select whatsapp from public.member_contacts where user_id = other));
  end if;
  return result;
end $$;

create or replace function public.end_conversation(intro uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if not public.is_participant(intro, me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.intros set status = 'ended', ended_by = me, answered_at = now()
   where id = intro and status = 'accepted';
  update public.profiles set dating_intro = null where dating_intro = intro;
end $$;

create function public.set_dating(intro uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  current_intro uuid;
begin
  if not public.is_active_member(me) or not public.is_participant(intro, me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select dating_intro into current_intro from public.profiles where user_id = me for update;
  if current_intro = intro then
    return;
  end if;
  if current_intro is not null then
    raise exception 'already_dating';
  end if;
  if not public.is_open_chat(intro, me) then
    raise exception 'closed';
  end if;
  update public.profiles set dating_intro = intro where user_id = me;
end $$;

create function public.stop_dating() returns void
language sql security definer set search_path = public as $$
  update public.profiles set dating_intro = null where user_id = auth.uid()
$$;

create function public.my_dating() returns table (intro_id uuid, other_name text)
language sql stable security definer set search_path = public as $$
  select p.dating_intro, public.member_name(public.other_of(p.dating_intro, auth.uid()))
    from public.profiles p
   where p.user_id = auth.uid() and p.dating_intro is not null
$$;

revoke execute on function public.is_recent(uuid), public.is_dating(uuid) from public, anon, authenticated;
revoke execute on function public.set_dating(uuid), public.stop_dating(), public.my_dating() from public, anon;
grant execute on function public.set_dating(uuid), public.stop_dating(), public.my_dating() to authenticated;
revoke execute on function public.touch_seen(), public.discover_members(int, int, uuid, timestamptz) from public, anon;
grant execute on function public.touch_seen(), public.discover_members(int, int, uuid, timestamptz) to authenticated;

-- Bodas --------------------------------------------------------------------------------
-- Una fila por boda. Si una de las dos cuentas se borra, la fila queda y la cifra no cambia.
create table public.marriages (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id),
  a uuid references public.accounts (id) on delete set null,
  b uuid references public.accounts (id) on delete set null,
  marked_by uuid,
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
alter table public.marriages enable row level security;
revoke all on public.marriages from anon, authenticated;

-- Personas con las que el miembro tiene o tuvo interés mutuo y que no están casadas.
create function public.marriage_partners(member uuid) returns table (user_id uuid, name text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_permission('mark_marriages');
  if not public.in_my_scope(member) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select distinct o.id, btrim(coalesce(o.first_name, '') || ' ' || coalesce(o.last_name, ''))
      from public.intros i
      join public.accounts o on o.id = case when i.from_id = member then i.to_id else i.from_id end
     where (i.from_id = member or i.to_id = member) and i.status in ('accepted', 'ended')
       and o.role = 'user' and o.status = 'active';
end $$;

create function public.mark_married(member uuid, partner uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.require_permission('mark_marriages');
  if not public.in_my_scope(member) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (select 1 from public.accounts where id in (member, partner) and status = 'married') then
    raise exception 'already_married';
  end if;
  if member = partner or not exists (
    select 1 from public.intros i join public.accounts o on o.id = partner
     where o.role = 'user' and o.status = 'active'
       and i.status in ('accepted', 'ended')
       and ((i.from_id = member and i.to_id = partner) or (i.from_id = partner and i.to_id = member))
  ) or (select status from public.accounts where id = member) <> 'active' then
    raise exception 'not_partner';
  end if;
  update public.accounts set status = 'married' where id in (member, partner);
  -- También a quien estaba conociendo a uno de los dos: esa conversación ya no puede seguir.
  update public.profiles set dating_intro = null
   where user_id in (member, partner)
      or dating_intro in (select id from public.intros where from_id in (member, partner) or to_id in (member, partner));
  insert into public.marriages (city_id, a, b, marked_by)
  values ((select city_id from public.accounts where id = member), member, partner, auth.uid());
  perform public.log_action('mark_married', member, '{}'::jsonb);
end $$;

create function public.unmark_married(member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  w public.marriages;
begin
  if public.my_role() not in ('admin', 'super_admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into w from public.marriages where (a = member or b = member) and undone_at is null for update;
  if not found then
    raise exception 'not_married';
  end if;
  update public.marriages set undone_at = now() where id = w.id;
  update public.accounts set status = 'active' where id in (w.a, w.b) and status = 'married';
  perform public.log_action('unmark_married', member, '{}'::jsonb);
end $$;

create function public.staff_marriage_info(member uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  st public.account_status;
  partner uuid;
begin
  if not public.is_staff() or not public.in_my_scope(member) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select status into st from public.accounts where id = member;
  select case when a = member then b else a end into partner
    from public.marriages where (a = member or b = member) and undone_at is null;
  return jsonb_build_object(
    'status', st,
    'partner_name', (select btrim(coalesce(first_name, '') || ' ' || coalesce(last_name, '')) from public.accounts where id = partner),
    'can_mark', st = 'active' and public.has_permission('mark_marriages'),
    'can_undo', st = 'married' and public.my_role() in ('admin', 'super_admin')
  );
end $$;

-- Cifras públicas: solo ciudad y número, nunca nombres ni fechas.
create function public.marriage_stats() returns table (city_id uuid, name_ar text, name_fr text, name_en text, n int)
language sql stable security definer set search_path = public as $$
  select c.id, c.name_ar, c.name_fr, c.name_en, count(*)::int
    from public.marriages w join public.cities c on c.id = w.city_id
   where w.undone_at is null
   group by c.id, c.name_ar, c.name_fr, c.name_en
   order by count(*) desc, c.name_fr
$$;

revoke execute on function public.marriage_partners(uuid), public.mark_married(uuid, uuid), public.unmark_married(uuid),
  public.staff_marriage_info(uuid) from public, anon;
grant execute on function public.marriage_partners(uuid), public.mark_married(uuid, uuid), public.unmark_married(uuid),
  public.staff_marriage_info(uuid) to authenticated;
revoke execute on function public.marriage_stats() from public;
grant execute on function public.marriage_stats() to anon, authenticated;

-- Borrar la cuenta ---------------------------------------------------------------------
-- Todo lo del miembro se va en cascada desde auth.users. Las denuncias contra él se quedan,
-- sin la persona, para el equipo de la ciudad en la que estaba.
alter table public.reports add column reported_city uuid references public.cities (id);
update public.reports r set reported_city = a.city_id from public.accounts a where a.id = r.reported_id;
alter table public.reports alter column reported_id drop not null;
alter table public.reports drop constraint reports_reported_id_fkey;
alter table public.reports add constraint reports_reported_id_fkey
  foreign key (reported_id) references public.accounts (id) on delete set null;

create function public.reports_set_city() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.reported_city := (select city_id from public.accounts where id = new.reported_id);
  return new;
end $$;
create trigger reports_set_city before insert on public.reports
  for each row execute function public.reports_set_city();

create function public.report_in_my_scope(city uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_role() in ('admin', 'super_admin') or (public.my_role() = 'coadmin' and city = public.my_city())
$$;

drop function public.staff_list_reports(text);
create function public.staff_list_reports(p_status text default 'open')
returns table (
  id uuid, reported_id uuid, reported_first text, reported_last text, reported_city uuid,
  reason text, note text, snapshot jsonb, status text, created_at timestamptz, closed_note text
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_permission('view_reports');
  return query
    select r.id, a.id, a.first_name, a.last_name, r.reported_city, r.reason, r.note, r.snapshot, r.status, r.created_at, r.closed_note
      from public.reports r
      left join public.accounts a on a.id = r.reported_id
     where public.report_in_my_scope(r.reported_city) and (p_status is null or r.status = p_status)
     order by r.created_at desc;
end $$;

create or replace function public.open_reports_count() returns int
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission('view_reports') then
    return 0;
  end if;
  return (select count(*)::int from public.reports r where r.status = 'open' and public.report_in_my_scope(r.reported_city));
end $$;

create or replace function public.close_report(report uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.reports;
begin
  perform public.require_permission('view_reports');
  select * into r from public.reports where id = report and status = 'open';
  if not found or not public.report_in_my_scope(r.reported_city) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'note_required';
  end if;
  update public.reports set status = 'closed', closed_by = auth.uid(), closed_note = btrim(p_note), closed_at = now()
   where id = report;
  perform public.log_action('close_report', r.reported_id, '{}'::jsonb);
end $$;

revoke execute on function public.reports_set_city(), public.report_in_my_scope(uuid) from public, anon, authenticated;
revoke execute on function public.staff_list_reports(text) from public, anon;
grant execute on function public.staff_list_reports(text) to authenticated;
