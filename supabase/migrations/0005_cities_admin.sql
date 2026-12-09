-- Zawaj · 0005 · gestión de ciudades (solo admin y super_admin)

create function public.upsert_city(
  p_id uuid, p_name_ar text, p_name_fr text, p_name_en text,
  p_center_ar text, p_center_fr text, p_center_en text, p_active boolean
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  result uuid;
begin
  if public.my_role() not in ('admin', 'super_admin') or public.my_role() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(trim(p_name_ar), '') = '' or coalesce(trim(p_name_fr), '') = '' or coalesce(trim(p_name_en), '') = '' then
    raise exception 'name_required';
  end if;
  if p_id is null then
    insert into public.cities (name_ar, name_fr, name_en, center_info_ar, center_info_fr, center_info_en, active)
    values (trim(p_name_ar), trim(p_name_fr), trim(p_name_en), coalesce(p_center_ar, ''), coalesce(p_center_fr, ''), coalesce(p_center_en, ''), coalesce(p_active, true))
    returning id into result;
  else
    update public.cities
       set name_ar = trim(p_name_ar), name_fr = trim(p_name_fr), name_en = trim(p_name_en),
           center_info_ar = coalesce(p_center_ar, ''), center_info_fr = coalesce(p_center_fr, ''),
           center_info_en = coalesce(p_center_en, ''), active = coalesce(p_active, true)
     where id = p_id
    returning id into result;
    if result is null then
      raise exception 'not_found';
    end if;
  end if;
  perform public.log_action('upsert_city', result, '{}'::jsonb);
  return result;
end $$;

-- Lista del staff para el panel: email solo para quien puede gestionar ese rol.
create function public.staff_list_team()
returns table (id uuid, email text, role public.app_role, city_id uuid, status public.account_status)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.has_permission('manage_coadmins') or public.has_permission('manage_admins')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select a.id, u.email::text, a.role, a.city_id, a.status
      from public.accounts a join auth.users u on u.id = a.id
     where a.role in ('coadmin', 'admin', 'super_admin')
     order by a.role desc, u.email;
end $$;
