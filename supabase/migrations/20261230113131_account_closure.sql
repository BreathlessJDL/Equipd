-- The normal username cooldown still applies to every user-initiated rename.
create or replace function public.enforce_profile_username_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  old_normalized text;
  new_normalized text;
begin
  old_normalized := lower(coalesce(trim(old.username), ''));
  new_normalized := lower(coalesce(trim(new.username), ''));

  if new_normalized = old_normalized then
    new.username_last_changed_at := old.username_last_changed_at;
    return new;
  end if;

  if old.username is not null
     and old.username_last_changed_at is not null
     and old.username_last_changed_at > now() - interval '30 days'
     and not coalesce((
       auth.role() = 'service_role' and old.deleted_at is null
       and new.deleted_at is not null and new.is_suspended
       and new.username = 'gone_' || substr(replace(new.id::text, '-', ''), 1, 8)
     ), false)
  then
    raise exception 'You can only change your username once every 30 days.'
      using errcode = 'P0001';
  end if;

  if new.username is not null then
    if not public.is_username_available(new.username, new.id) then
      raise exception 'That username is already taken.'
        using errcode = '23505';
    end if;
  end if;

  new.username_last_changed_at := now();
  return new;
end;
$$;


-- Same gate for preview and final submission. Never accept a client-supplied
-- seller declaration or erase reporting evidence while a review is outstanding.
create or replace function public.evaluate_account_closure(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  evaluation jsonb;
  reasons jsonb;
begin
  if auth.role() is distinct from 'service_role' or p_user_id is null then
    raise exception 'Server access required';
  end if;
  evaluation := public.evaluate_account_deletion(p_user_id);
  reasons := evaluation->'blockers';
  if jsonb_typeof(reasons) is distinct from 'array'
     or (evaluation->>'allowed')::boolean is distinct from (jsonb_array_length(reasons)=0) then
    raise exception 'Eligibility unavailable';
  end if;
  if exists (select 1 from public.payments where (buyer_id=p_user_id or seller_id=p_user_id)
             and status::text in ('pending','awaiting_seller_setup'))
    or exists (select 1 from public.payments p where p.buyer_id=p_user_id
               and p.status::text='paid' and not exists
                 (select 1 from public.orders o where o.payment_id=p.id and o.buyer_id=p_user_id))
    or exists (select 1 from public.listings where seller_id=p_user_id
             and (status in ('reserved','in_progress') or quantity_reserved > 0)) then
    reasons := reasons || jsonb_build_array(jsonb_build_object('code','reserved',
      'message','Resolve pending checkouts and reservations first.'));
  end if;
  if exists (select 1 from public.payments where seller_id=p_user_id
               and (paid_at is not null or status::text in ('paid','refunded')))
     or exists (select 1 from public.orders where seller_id=p_user_id
               and (fulfilment_status::text in ('completed','refunded') or payout_status::text='paid')) then
    reasons := reasons || jsonb_build_array(jsonb_build_object('code','seller_review',
      'message','You have a sales history. Equipd support needs to check which transaction records must be kept before closing your account.'));
  end if;
  return evaluation || jsonb_build_object('allowed',jsonb_array_length(reasons)=0,'blockers',reasons);
end;
$$;
revoke all on function public.evaluate_account_closure(uuid) from public, anon, authenticated;
grant execute on function public.evaluate_account_closure(uuid) to service_role;

-- One transaction: failures roll back the pending suspension too.
create or replace function public.close_marketplace_account(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  result jsonb;
  ordinary uuid[];
  uploads text[];
  account public.profiles%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Server access required';
  end if;
  select * into strict account from public.profiles where id=p_user_id for update;
  if account.is_admin or account.is_official_equipd or account.is_suspended
      or account.deleted_at is not null or account.deletion_requested_at is not null then
    raise exception 'Account requires support review';
  end if;
  result := public.evaluate_account_closure(p_user_id);
  if (result->>'allowed')::boolean is distinct from true then
    return jsonb_build_object('ok',false,'evaluation',result);
  end if;
  result := public.begin_account_deletion(p_user_id);
  if (result->>'pending')::boolean is distinct from true then return result; end if;
  result := public.anonymize_deleted_account(p_user_id);
  if (result->>'ok')::boolean is distinct from true then
    raise exception 'Deletion eligibility changed';
  end if;
  update public.wanted_requests set location=null, latitude=null, longitude=null, criteria='{}'
    where user_id=p_user_id;
  -- Minimise the departing user's side only. Keep evidence out of the
  -- automatic path, including reports that point to a single message.
  select array_agg(c.id) into ordinary
  from public.conversations c
  where p_user_id in (c.buyer_id,c.seller_id)
    and not exists (
      select 1 from public.orders o
      where o.buyer_id=c.buyer_id and o.seller_id=c.seller_id
        and o.listing_id is not distinct from c.listing_id
        and (o.fulfilment_status::text is distinct from 'cancelled'
          or exists(select 1 from public.order_disputes d where d.order_id=o.id)
          or exists(select 1 from public.transaction_support_requests t where t.order_id=o.id))
    )
    and not exists (
      select 1 from public.payments p
      where p.buyer_id=c.buyer_id and p.seller_id=c.seller_id
        and p.listing_id is not distinct from c.listing_id
        and (p.paid_at is not null or p.status::text in ('paid','refunded'))
    )
    and not exists (
      select 1 from public.reports r
      where r.conversation_id=c.id
        or (r.listing_id=c.listing_id and r.conversation_id is null and r.message_id is null)
        or exists(select 1 from public.messages m where m.id=r.message_id and m.conversation_id=c.id)
    )
    and not exists (
      select 1 from public.suspicious_message_flags f
      where f.conversation_id=c.id
        or exists(select 1 from public.messages m where m.id=f.message_id and m.conversation_id=c.id)
    );

  update public.notifications n set body='Message removed'
  from public.conversations c
  where c.id=any(ordinary) and n.type::text='message_received'
    and n.link_url='/messages/'||c.id::text
    and n.user_id=case when c.seller_id=p_user_id then c.buyer_id else c.seller_id end;
  delete from public.notifications where user_id=p_user_id;

  update public.messages set body='Message removed'
    where conversation_id=any(ordinary) and sender_id=p_user_id and message_type::text='text';
  update public.offers set message=null
    where conversation_id=any(ordinary) and message is not null
      and case when direction::text='seller_to_buyer' then seller_id else buyer_id end=p_user_id;

  with removed as (
    delete from public.message_attachments a
    where a.conversation_id=any(ordinary) and a.uploader_id=p_user_id
      and split_part(a.storage_path,'/',1)=a.conversation_id::text
      and split_part(a.storage_path,'/',2)=p_user_id::text
      and a.storage_path ~ '^[^/]+/[^/]+/[a-zA-Z0-9_-]+[.](jpg|jpeg|webp|png)$'
      and not exists (select 1 from public.message_attachments other
        where other.storage_path=a.storage_path and other.id<>a.id)
    returning a.storage_path
  ) select coalesce(array_agg(storage_path),array[]::text[]) into uploads from removed;

  perform public.record_account_media_cleanup(p_user_id,
    jsonb_build_object('pending',true,'enquiryPaths',uploads));
  return jsonb_build_object('ok',true,'enquiryPaths',uploads);
end;
$$;
revoke all on function public.close_marketplace_account(uuid) from public, anon, authenticated;
grant execute on function public.close_marketplace_account(uuid) to service_role;
notify pgrst, 'reload schema';
