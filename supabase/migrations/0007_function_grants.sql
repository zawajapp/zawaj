-- Zawaj · 0007 · nadie llama a una función que no le corresponde
-- (las comprobaciones internas ya lo impedían; esto cierra la puerta antes)

-- Solo uso interno (funciones security definer y triggers).
revoke execute on function public.in_my_scope(uuid) from public, anon, authenticated;
revoke execute on function public.require_permission(public.app_permission) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.protect_super_admin() from public, anon, authenticated;
revoke execute on function public.protect_super_admin_auth_user() from public, anon, authenticated;

-- Solo para personas con sesión iniciada.
revoke execute on function public.assign_staff_role(uuid, public.app_role, uuid) from public, anon;
revoke execute on function public.ban_account(uuid) from public, anon;
revoke execute on function public.generate_activation_code(uuid, boolean) from public, anon;
revoke execute on function public.redeem_activation_code(text) from public, anon;
revoke execute on function public.remove_staff(uuid) from public, anon;
revoke execute on function public.set_role_permission(public.app_role, public.app_permission, boolean) from public, anon;
revoke execute on function public.set_user_status(uuid, public.account_status) from public, anon;
revoke execute on function public.staff_find_pending_by_email(text) from public, anon;
revoke execute on function public.staff_list_accounts(public.account_status, text) from public, anon;
revoke execute on function public.staff_list_team() from public, anon;
revoke execute on function public.upsert_city(uuid, text, text, text, text, text, text, boolean) from public, anon;
revoke execute on function public.has_permission(public.app_permission) from public, anon;

grant execute on function
  public.assign_staff_role(uuid, public.app_role, uuid), public.ban_account(uuid),
  public.generate_activation_code(uuid, boolean), public.redeem_activation_code(text),
  public.remove_staff(uuid), public.set_role_permission(public.app_role, public.app_permission, boolean),
  public.set_user_status(uuid, public.account_status), public.staff_find_pending_by_email(text),
  public.staff_list_accounts(public.account_status, text), public.staff_list_team(),
  public.upsert_city(uuid, text, text, text, text, text, text, boolean), public.has_permission(public.app_permission)
to authenticated;

alter function public.normalize_code(text) set search_path = public;
