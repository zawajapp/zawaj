-- Fase 4 · Hablar (requiere 0013_intro_ended): chat cifrado entre personas con interés mutuo, compartir contacto,
-- terminar la conversación y denuncias. Ningún rol del equipo tiene función para leer los chats.

-- Ajustes que en el futuro se podrán cambiar desde el panel -------------------------------
create table public.app_settings (
  key text primary key,
  value jsonb not null
);
insert into public.app_settings (key, value) values
  ('end_wait_hours', '24'),
  ('messages_per_minute', '30');
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;

create function public.setting_int(k text) returns int
language sql stable security definer set search_path = public as $$
  select (value #>> '{}')::int from public.app_settings where key = k
$$;

-- Terminar una conversación: el estado 'ended' se crea en 0013 (intro_ended) ----------------
alter table public.intros add column ended_by uuid references public.accounts (id) on delete set null;

-- Clave de cifrado: en Supabase, en el Vault; en las pruebas, un ajuste de sesión.
create function public.chat_key() returns text
language plpgsql stable security definer set search_path = public as $$
declare
  k text;
begin
  if exists (select 1 from pg_namespace where nspname = 'vault') then
    execute 'select decrypted_secret from vault.decrypted_secrets where name = ''chat_key'' limit 1' into k;
  else
    -- Solo en las pruebas (PGlite no tiene Vault).
    k := current_setting('zawaj.chat_key_test', true);
  end if;
  if k is null or char_length(k) < 16 then
    raise exception 'chat_key_missing';
  end if;
  return k;
end $$;

-- Tablas ---------------------------------------------------------------------------------
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  intro_id uuid not null references public.intros (id) on delete cascade,
  sender_id uuid not null references public.accounts (id) on delete cascade,
  body bytea not null,
  created_at timestamptz not null default clock_timestamp()
);
create index messages_intro_idx on public.messages (intro_id, created_at);
create index messages_sender_idx on public.messages (sender_id, created_at);

create table public.chat_reads (
  intro_id uuid not null references public.intros (id) on delete cascade,
  user_id uuid not null references public.accounts (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (intro_id, user_id)
);

create table public.contact_shares (
  intro_id uuid not null references public.intros (id) on delete cascade,
  user_id uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (intro_id, user_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.accounts (id) on delete set null,
  reported_id uuid not null references public.accounts (id) on delete cascade,
  intro_id uuid references public.intros (id) on delete set null,
  reason text not null check (reason in ('inappropriate', 'fake', 'harassment', 'money', 'other')),
  note text check (note is null or char_length(note) <= 500),
  snapshot jsonb not null default '[]'::jsonb,
  status text not null default 'open' check (status in ('open', 'closed')),
  closed_by uuid,
  closed_note text,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index reports_reported_idx on public.reports (reported_id, status);

alter table public.messages enable row level security;
alter table public.chat_reads enable row level security;
alter table public.contact_shares enable row level security;
alter table public.reports enable row level security;
revoke all on public.messages, public.chat_reads, public.contact_shares, public.reports from anon, authenticated;

-- Ayudas ---------------------------------------------------------------------------------
create function public.is_participant(intro uuid, me uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.intros where id = intro and (from_id = me or to_id = me) and status in ('accepted', 'ended'))
$$;

create function public.other_of(intro uuid, me uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select case when from_id = me then to_id else from_id end from public.intros where id = intro
$$;

-- Abierta = aceptada y las dos personas siguen visibles.
create function public.is_open_chat(intro uuid, me uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.intros i
     where i.id = intro and i.status = 'accepted' and (i.from_id = me or i.to_id = me)
       and public.is_visible_member(i.from_id) and public.is_visible_member(i.to_id)
  )
$$;

-- Conversaciones --------------------------------------------------------------------------
create function public.my_conversations()
returns table (
  intro_id uuid, other_id uuid, other_name text, other_main_photo uuid, other_visible boolean,
  status public.intro_status, last_body text, last_at timestamptz, unread boolean
)
language plpgsql stable security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k text;
begin
  if not public.is_active_member(me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  k := public.chat_key();
  return query
    with c as (
      select i.id, case when i.from_id = me then i.to_id else i.from_id end as other, i.status, i.answered_at
        from public.intros i
       where (i.from_id = me or i.to_id = me) and i.status in ('accepted', 'ended')
    )
    select c.id, c.other,
           case when public.is_visible_member(c.other) then public.member_name(c.other) end,
           case when public.is_visible_member(c.other) then (select ph.id from public.photos ph where ph.user_id = c.other and ph.is_main) end,
           public.is_visible_member(c.other),
           c.status,
           (select left(extensions.pgp_sym_decrypt(m.body, k), 80) from public.messages m where m.intro_id = c.id order by m.created_at desc limit 1),
           coalesce((select max(m.created_at) from public.messages m where m.intro_id = c.id), c.answered_at),
           exists (
             select 1 from public.messages m
              where m.intro_id = c.id and m.sender_id <> me
                and m.created_at > coalesce((select r.last_read_at from public.chat_reads r where r.intro_id = c.id and r.user_id = me), '-infinity')
           )
      from c
     order by 8 desc nulls last;
end $$;

create function public.get_messages(intro uuid, p_after timestamptz default null)
returns table (id uuid, mine boolean, body text, created_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k text;
begin
  if not public.is_active_member(me) or not public.is_participant(intro, me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  k := public.chat_key();
  insert into public.chat_reads (intro_id, user_id, last_read_at) values (intro, me, clock_timestamp())
    on conflict (intro_id, user_id) do update set last_read_at = excluded.last_read_at;
  -- Al abrir: los 500 más recientes, en orden. Después: solo los nuevos.
  return query
    select x.id, x.mine, x.body, x.created_at
      from (
        select m.id, m.sender_id = me as mine, extensions.pgp_sym_decrypt(m.body, k) as body, m.created_at
          from public.messages m
         where m.intro_id = intro and (p_after is null or m.created_at > p_after)
         order by m.created_at desc
         limit 500
      ) x
     order by x.created_at;
end $$;

create function public.send_message(intro uuid, body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  msg text := regexp_replace(coalesce(body, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  new_id uuid;
begin
  if not public.is_active_member(me) or not public.is_participant(intro, me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.is_open_chat(intro, me) then
    raise exception 'closed';
  end if;
  if char_length(msg) < 1 or char_length(msg) > 1000 then
    raise exception 'message_length';
  end if;
  if public.contact_like(msg) then
    raise exception 'message_contact';
  end if;
  -- Un envío a la vez por persona, para que una ráfaga no pase el límite.
  perform pg_advisory_xact_lock(hashtext('send_message:' || me::text));
  if (select count(*) from public.messages m where m.sender_id = me and m.created_at > now() - interval '1 minute')
     >= coalesce(public.setting_int('messages_per_minute'), 30) then
    raise exception 'slow_down';
  end if;
  insert into public.messages (intro_id, sender_id, body)
  values (intro, me, extensions.pgp_sym_encrypt(msg, public.chat_key()))
  returning id into new_id;
  insert into public.chat_reads (intro_id, user_id, last_read_at) values (intro, me, clock_timestamp())
    on conflict (intro_id, user_id) do update set last_read_at = excluded.last_read_at;
  return new_id;
end $$;

create function public.unread_count() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int
    from public.intros i
   where (i.from_id = auth.uid() or i.to_id = auth.uid()) and i.status in ('accepted', 'ended')
     and exists (
       select 1 from public.messages m
        where m.intro_id = i.id and m.sender_id <> auth.uid()
          and m.created_at > coalesce((select r.last_read_at from public.chat_reads r where r.intro_id = i.id and r.user_id = auth.uid()), '-infinity')
     )
$$;

-- Estado de la conversación y contacto compartido ------------------------------------------
create function public.conversation_state(intro uuid) returns jsonb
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
    'i_shared', i_shared,
    'they_shared', they_shared,
    'my_whatsapp_set', exists (select 1 from public.member_contacts where user_id = me and whatsapp is not null)
  );
  if is_open and i_shared and they_shared then
    result := result || jsonb_build_object('other_whatsapp', (select whatsapp from public.member_contacts where user_id = other));
  end if;
  return result;
end $$;

create function public.share_contact(intro uuid, on_ boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if not public.is_active_member(me) or not public.is_participant(intro, me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.is_open_chat(intro, me) then
    raise exception 'closed';
  end if;
  if on_ then
    if not exists (select 1 from public.member_contacts where user_id = me and whatsapp is not null) then
      raise exception 'no_whatsapp';
    end if;
    insert into public.contact_shares (intro_id, user_id) values (intro, me) on conflict do nothing;
  else
    if exists (select 1 from public.contact_shares where intro_id = intro and user_id = public.other_of(intro, me))
       and exists (select 1 from public.contact_shares where intro_id = intro and user_id = me) then
      raise exception 'already_shared';
    end if;
    delete from public.contact_shares where intro_id = intro and user_id = me;
  end if;
end $$;

create function public.end_conversation(intro uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
begin
  if not public.is_participant(intro, me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.intros set status = 'ended', ended_by = me, answered_at = now()
   where id = intro and status = 'accepted';
end $$;

-- send_intro: también espera tras una conversación terminada --------------------------------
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

-- get_member: muestra la espera tras una conversación terminada --------------------------------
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

-- Denuncias --------------------------------------------------------------------------------
create function public.report_member(target uuid, intro uuid, reason text, note text, message_ids uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  k text;
  snap jsonb := '[]'::jsonb;
  new_id uuid;
begin
  if not public.is_active_member(me) or target = me
     or not exists (select 1 from public.accounts where id = target and role = 'user') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not (
    public.can_see_each_other(me, target)
    or exists (select 1 from public.intros where (from_id = me and to_id = target) or (from_id = target and to_id = me))
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if reason is null or reason not in ('inappropriate', 'fake', 'harassment', 'money', 'other') then
    raise exception 'reason';
  end if;
  if note is not null and char_length(note) > 500 then
    raise exception 'note_length';
  end if;
  if coalesce(array_length(message_ids, 1), 0) > 20 then
    raise exception 'too_many_messages';
  end if;
  if intro is not null then
    if not exists (select 1 from public.intros where id = intro and ((from_id = me and to_id = target) or (from_id = target and to_id = me))) then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if coalesce(array_length(message_ids, 1), 0) > 0 then
      k := public.chat_key();
      select coalesce(jsonb_agg(jsonb_build_object(
               'at', m.created_at,
               'from', case when m.sender_id = me then 'reporter' else 'reported' end,
               'body', extensions.pgp_sym_decrypt(m.body, k)
             ) order by m.created_at), '[]'::jsonb)
        into snap
        from public.messages m
       where m.intro_id = intro and m.id = any (message_ids);
    end if;
  end if;
  insert into public.reports (reporter_id, reported_id, intro_id, reason, note, snapshot)
  values (me, target, intro, reason, nullif(btrim(coalesce(note, '')), ''), snap)
  returning id into new_id;
  return new_id;
end $$;

create function public.staff_list_reports(p_status text default 'open')
returns table (
  id uuid, reported_id uuid, reported_first text, reported_last text, reported_city uuid,
  reason text, note text, snapshot jsonb, status text, created_at timestamptz, closed_note text
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.require_permission('view_reports');
  return query
    select r.id, r.reported_id, a.first_name, a.last_name, a.city_id, r.reason, r.note, r.snapshot, r.status, r.created_at, r.closed_note
      from public.reports r
      join public.accounts a on a.id = r.reported_id
     where public.in_my_scope(r.reported_id) and (p_status is null or r.status = p_status)
     order by r.created_at desc;
end $$;

create function public.open_reports_count() returns int
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_permission('view_reports') then
    return 0;
  end if;
  return (select count(*)::int from public.reports r where r.status = 'open' and public.in_my_scope(r.reported_id));
end $$;

create function public.close_report(report uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare
  target uuid;
begin
  perform public.require_permission('view_reports');
  select reported_id into target from public.reports where id = report and status = 'open';
  if target is null or not public.in_my_scope(target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'note_required';
  end if;
  update public.reports set status = 'closed', closed_by = auth.uid(), closed_note = btrim(p_note), closed_at = now()
   where id = report;
  perform public.log_action('close_report', target, '{}'::jsonb);
end $$;

-- Permisos ---------------------------------------------------------------------------------
revoke execute on function
  public.setting_int(text), public.chat_key(), public.is_participant(uuid, uuid), public.other_of(uuid, uuid), public.is_open_chat(uuid, uuid)
from public, anon, authenticated;
revoke execute on function
  public.my_conversations(), public.get_messages(uuid, timestamptz), public.send_message(uuid, text), public.unread_count(),
  public.conversation_state(uuid), public.share_contact(uuid, boolean), public.end_conversation(uuid),
  public.report_member(uuid, uuid, text, text, uuid[]), public.staff_list_reports(text), public.open_reports_count(),
  public.close_report(uuid, text)
from public, anon;
grant execute on function
  public.my_conversations(), public.get_messages(uuid, timestamptz), public.send_message(uuid, text), public.unread_count(),
  public.conversation_state(uuid), public.share_contact(uuid, boolean), public.end_conversation(uuid),
  public.report_member(uuid, uuid, text, text, uuid[]), public.staff_list_reports(text), public.open_reports_count(),
  public.close_report(uuid, text)
to authenticated;

-- Clave del chat en el Vault (solo en Supabase): se crea una vez, aleatoria.
do $$
declare
  found_key boolean;
begin
  if exists (select 1 from pg_namespace where nspname = 'vault') then
    execute 'select exists (select 1 from vault.secrets where name = ''chat_key'')' into found_key;
    if not found_key then
      execute 'select vault.create_secret(encode(extensions.gen_random_bytes(32), ''base64''), ''chat_key'', ''Clave de cifrado de los mensajes de Zawaj'')';
    end if;
  end if;
end $$;
