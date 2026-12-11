-- Ajustes que cambia el Super Admin desde el panel, y aviso en tiempo real de mensajes nuevos.

-- Ajustes ------------------------------------------------------------------------------
insert into public.app_settings (key, value) values ('declined_wait_days', '30'), ('max_pending', '5')
  on conflict (key) do nothing;

-- Límites seguros: los mismos que src/lib/settings/limits.ts.
create function public.set_setting(p_key text, p_value int) returns void
language plpgsql security definer set search_path = public as $$
declare
  lo int;
  hi int;
  old int;
begin
  if public.my_role() is distinct from 'super_admin' then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select l.lo, l.hi into lo, hi from (values
    ('end_wait_hours', 0, 720),
    ('messages_per_minute', 5, 120),
    ('inactive_days', 7, 365),
    ('declined_wait_days', 0, 365),
    ('max_pending', 1, 20)
  ) as l(k, lo, hi) where l.k = p_key;
  if lo is null then
    raise exception 'unknown_setting';
  end if;
  if p_value is null or p_value < lo or p_value > hi then
    raise exception 'out_of_range';
  end if;
  old := public.setting_int(p_key);
  insert into public.app_settings (key, value) values (p_key, to_jsonb(p_value))
    on conflict (key) do update set value = excluded.value;
  perform public.log_action('set_setting', null, jsonb_build_object('key', p_key, 'from', old, 'to', p_value));
end $$;

-- Los cinco números, para que las pantallas los muestren. No son secretos.
create function public.public_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'end_wait_hours', coalesce(public.setting_int('end_wait_hours'), 24),
    'messages_per_minute', coalesce(public.setting_int('messages_per_minute'), 30),
    'inactive_days', coalesce(public.setting_int('inactive_days'), 30),
    'declined_wait_days', coalesce(public.setting_int('declined_wait_days'), 30),
    'max_pending', coalesce(public.setting_int('max_pending'), 5)
  )
$$;

-- Las reglas leen los ajustes en vez de números fijos.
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
           and answered_at > now() - make_interval(days => coalesce(public.setting_int('declined_wait_days'), 30))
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
     where status = 'declined' and from_id = me and to_id = target and answered_at > now() - make_interval(days => coalesce(public.setting_int('declined_wait_days'), 30))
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
  if (select count(*) from public.intros where from_id = me and status = 'pending') >= coalesce(public.setting_int('max_pending'), 5) then
    raise exception 'too_many_pending';
  end if;
  insert into public.intros (from_id, to_id, message) values (me, target, msg) returning id into new_id;
  return new_id;
end $$;

revoke execute on function public.set_setting(text, int), public.public_settings() from public, anon;
grant execute on function public.set_setting(text, int), public.public_settings() to authenticated;

-- Aviso en tiempo real ---------------------------------------------------------------------
-- ¿Puede quien llama escuchar este canal? Solo «chat:<id>» de una conversación suya.
create function public.can_listen_chat(topic text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  intro uuid;
begin
  if topic is null or topic !~* '^chat:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  intro := substring(topic from 6)::uuid;
  return public.is_participant(intro, auth.uid());
end $$;

-- Cada mensaje nuevo avisa por el canal privado de su conversación, sin el texto.
-- Si Realtime no está o falla, el mensaje se guarda igual.
create function public.notify_new_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from pg_namespace where nspname = 'realtime') then
    begin
      execute 'select realtime.send($1, $2, $3, true)'
        using jsonb_build_object('intro', new.intro_id), 'new', 'chat:' || new.intro_id;
    exception when others then
      null;
    end;
  end if;
  return new;
end $$;
create trigger messages_notify after insert on public.messages
  for each row execute function public.notify_new_message();

revoke execute on function public.notify_new_message() from public, anon, authenticated;
revoke execute on function public.can_listen_chat(text) from public, anon;
grant execute on function public.can_listen_chat(text) to authenticated;

-- Solo en Supabase: quién puede escuchar los canales privados de chat.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'realtime')
     and exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'realtime' and c.relname = 'messages') then
    execute 'drop policy if exists "chat participants receive" on realtime.messages';
    execute 'create policy "chat participants receive" on realtime.messages for select to authenticated '
         || 'using (realtime.messages.extension = ''broadcast'' and public.can_listen_chat(realtime.topic()))';
  end if;
end $$;
