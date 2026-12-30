-- Reuse the standard closure transaction and retain attribution on its audit row.
alter table public.account_deletion_events
  add column closed_by_admin uuid,
  add column admin_reason text;

create function public.admin_close_marketplace_account(
  p_user_id uuid, p_admin_id uuid, p_session_id uuid, p_reason text
) returns jsonb language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  result jsonb;
begin
  if auth.role() is distinct from 'service_role' or p_user_id is null
     or p_user_id = p_admin_id or p_reason is null
     or p_reason not in ('user_request','duplicate','test_account','moderation') then
    raise exception 'Invalid administrative closure';
  end if;

  perform 1 from public.profiles
  where id=p_admin_id and is_admin and not is_suspended
    and deleted_at is null and deletion_requested_at is null
  for share;
  if not found or not exists (
    select 1 from auth.sessions where id=p_session_id and user_id=p_admin_id
  ) then
    raise exception 'Active administrator session required';
  end if;

  result := public.close_marketplace_account(p_user_id);
  if (result->>'ok')::boolean then
    update public.account_deletion_events set closed_by_admin=p_admin_id, admin_reason=p_reason
      where user_id=p_user_id and created_at=now() and closed_by_admin is null;
    if not found then raise exception 'Missing closure event'; end if;
  end if;
  return result;
end;
$$;
revoke all on function public.admin_close_marketplace_account(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.admin_close_marketplace_account(uuid,uuid,uuid,text) to service_role;
notify pgrst, 'reload schema';
