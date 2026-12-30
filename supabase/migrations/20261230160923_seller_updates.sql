-- Append-only preference history. No subscriber list or email addresses exposed to clients.
create table public.seller_email_choices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  opted_in boolean not null,
  source text not null check (source in ('signup','settings','email_change')),
  wording_version text not null default 'seller_updates_v1',
  wording text not null default 'Email me about new Equipd features, selling tips and marketplace news.',
  recorded_at timestamptz not null default clock_timestamp()
);
create index seller_email_choices_latest on public.seller_email_choices (user_id, id desc);
alter table public.seller_email_choices enable row level security;
revoke all on public.seller_email_choices from public, anon, authenticated;

-- Read the initial email-registration choice once. Later metadata edits cannot opt anyone in.
-- Never carry an opt-in over to another email address.
create function public.record_seller_email_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='INSERT' then
    if new.raw_app_meta_data->>'provider'='email'
       and new.raw_user_meta_data->>'seller_updates'='seller_updates_v1' then
      insert into public.seller_email_choices(user_id,opted_in,source) values(new.id,true,'signup');
    end if;
  elsif old.email is distinct from new.email then
    insert into public.seller_email_choices(user_id,opted_in,source) values(new.id,false,'email_change');
  end if;
  return new;
end $$;
revoke all on function public.record_seller_email_signup() from public,anon,authenticated;
create trigger seller_email_signup after insert or update of email on auth.users
for each row execute function public.record_seller_email_signup();

-- Store only address fingerprints and event evidence. Never auto-enrol on resubscribe.
create table public.seller_update_events (
  event_id text primary key check (length(event_id) between 1 and 512),
  address_key text not null check (address_key ~ '^[0-9a-f]{64}$'),
  kind text not null check (kind in ('unsubscribe','group_unsubscribe','group_resubscribe')),
  occurred_at timestamptz not null
);
create index seller_update_events_address on public.seller_update_events(address_key, occurred_at desc);
alter table public.seller_update_events enable row level security;
revoke all on public.seller_update_events from public,anon,authenticated,service_role;
grant insert on public.seller_update_events to service_role;
create function public.record_seller_update_events(events jsonb) returns void
language sql security invoker set search_path = '' as $$
  insert into public.seller_update_events(event_id,address_key,kind,occurred_at)
  select event_id,address_key,kind,occurred_at
  from jsonb_to_recordset(events) as e(event_id text,address_key text,kind text,occurred_at timestamptz)
  on conflict do nothing
$$;
revoke all on function public.record_seller_update_events(jsonb) from public,anon,authenticated;
grant execute on function public.record_seller_update_events(jsonb) to service_role;

-- Global opt-outs always win. When timestamps tie, prefer opt-out.
create function public.seller_update_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  with provider as (
    select max(occurred_at) filter (where kind='group_resubscribe') as restored,
           max(occurred_at) filter (where kind='group_unsubscribe') as stopped,
           count(*) filter (where kind='unsubscribe') > 0 as global_stop
    from public.seller_update_events
    where address_key=(select encode(sha256(convert_to(lower(btrim(email)), 'UTF8')), 'hex')
                         from auth.users where id=auth.uid() and email_confirmed_at is not null)
  ), choice as (
    select c.opted_in,c.recorded_at from public.seller_email_choices c
    join auth.users u on u.id=c.user_id
    where c.user_id=auth.uid() and u.email_confirmed_at is not null
    order by c.id desc limit 1
  ), state as (
    select global_stop or (stopped is not null and (restored is null or restored<=stopped)) as blocked,
           coalesce(opted_in and (stopped is null or recorded_at>restored),false) as allowed
    from provider left join choice on true
  )
  select jsonb_build_object('enabled',allowed and not blocked,'blocked',blocked) from state
$$;
revoke all on function public.seller_update_state() from public,anon;
grant execute on function public.seller_update_state() to authenticated;

create function public.set_my_seller_updates(p_enabled boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_enabled is null or not exists(select from auth.users where id=auth.uid()
      and (not p_enabled or email_confirmed_at is not null) for update) then
    raise exception 'Verified account required';
  end if;
  if p_enabled and (public.seller_update_state()->>'blocked')::boolean then
    raise exception 'Email updates are suppressed';
  end if;
  insert into public.seller_email_choices(user_id,opted_in,source) values(auth.uid(),p_enabled,'settings');
  return (public.seller_update_state()->>'enabled')::boolean;
end $$;

-- A single owner-scoped lookup regardless of inventory size. Never change selling mode here.
create function public.my_buy_now_announcement() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('listing_id',l.id,'ready',public.buy_now_ready(l))
  from public.listings l join public.profiles p on p.id=l.seller_id
  where l.seller_id=auth.uid() and l.quantity_total=1 and l.quantity_available=1
    and l.quantity_reserved=0 and l.price_pence>0 and l.source is distinct from 'import'
    and public.listing_is_publicly_visible(l) and public.listing_has_images(l.id)
    and p.deleted_at is null and p.deletion_requested_at is null and not coalesce(p.is_suspended,false)
    and exists(select from public.buy_now_control where enabled and heartbeat>now()-interval '3 minutes')
    and (select count(*) from public.buy_now_requests where seller_id=auth.uid() and strike)<3
    and not exists(select from public.buy_now_settings where seller_id=auth.uid())
    and (not coalesce(p.stripe_onboarding_complete,false) or public.buy_now_ready(l))
  order by l.created_at desc,l.id limit 1
$$;
revoke all on function public.set_my_seller_updates(boolean),public.my_buy_now_announcement() from public,anon;
grant execute on function public.set_my_seller_updates(boolean),public.my_buy_now_announcement() to authenticated;
