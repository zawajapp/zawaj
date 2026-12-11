-- Zawaj · 0009 · el segundo factor es opcional para el staff
-- Quien NO lo ha activado trabaja con su contraseña.
-- Quien SÍ lo ha activado no tiene ningún poder hasta usarlo en esa sesión (aal2).
create or replace function public.my_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select case
    when a.role <> 'user'
     and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2'
     and exists (select 1 from auth.mfa_factors f where f.user_id = a.id and f.status = 'verified')
    then null
    else a.role
  end
  from public.accounts a where a.id = auth.uid()
$$;
