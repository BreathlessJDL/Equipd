-- Offers remain the default. Only service functions can write purchase state.
create table public.buy_now_control (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 heartbeat timestamptz
);
insert into public.buy_now_control default values;
alter table public.buy_now_control enable row level security;
revoke all on public.buy_now_control from public,anon,authenticated,service_role;
grant select,update(heartbeat) on public.buy_now_control to service_role;
create table public.buy_now_settings (
  listing_id uuid primary key references public.listings on delete cascade,
  seller_id uuid not null references public.profiles,
  price_pence integer not null check(price_pence > 0),
  enabled_at timestamptz not null default now()
);
create table public.buy_now_requests (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings,
  buyer_id uuid not null references public.profiles,
  seller_id uuid not null references public.profiles,
  method public.order_type not null,
  price_pence integer not null check(price_pence>0),
  protection integer not null,
  seller_fee integer not null,
  state text not null default 'checkout' check(state in
    ('checkout','authorised','capturing','cancelling','paid','cancelled')),
  created_at timestamptz not null default now(),
  checkout_until timestamptz not null default now()+interval '31 minutes',
  authorised_at timestamptz,
  deadline timestamptz,
  session_id text unique,
  intent_id text unique,
  reason text,
  strike boolean not null default false,
  order_id uuid unique references public.orders,
  next_check timestamptz not null default now(),
  check (buyer_id<>seller_id)
);
create unique index buy_now_single_stock on public.buy_now_requests(listing_id)
  where state not in ('paid','cancelled');
create unique index buy_now_single_checkout on public.buy_now_requests(buyer_id) where state='checkout';
create index buy_now_seller on public.buy_now_requests(seller_id);
create index buy_now_due on public.buy_now_requests(next_check) where state not in ('paid','cancelled');
alter table public.buy_now_settings enable row level security;
alter table public.buy_now_requests enable row level security;
revoke all on public.buy_now_settings, public.buy_now_requests from public,anon,authenticated;
grant select,insert,update,delete on public.buy_now_settings to service_role;
grant select,update on public.buy_now_requests to service_role;

-- Direct orders must have exactly one purchase source.
alter table public.payments alter column offer_id drop not null,
 add column buy_now_id uuid unique references public.buy_now_requests,
 add constraint payment_purchase_source check(num_nonnulls(offer_id,buy_now_id)=1);
alter table public.orders alter column offer_id drop not null,
 add column buy_now_id uuid unique references public.buy_now_requests,
 add constraint order_purchase_source check(num_nonnulls(offer_id,buy_now_id)=1);

create function public.buy_now_ready(l public.listings) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select from public.buy_now_control where enabled and heartbeat>now()-interval '3 minutes')
    and l.quantity_total=1 and l.source is distinct from 'import'
    and public.listing_has_images(l.id) and public.listing_is_publicly_visible(l)
    and exists(select from public.profiles p where p.id=l.seller_id
      and p.stripe_onboarding_complete and p.stripe_account_id is not null
      and not coalesce(p.is_suspended,false) and p.deleted_at is null and p.deletion_requested_at is null)
    and (select count(*) from public.buy_now_requests b where b.seller_id=l.seller_id and b.strike)<3
$$;

create function public.buy_now_status(p_listing uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('available',coalesce(public.buy_now_ready(l) and s.listing_id is not null
    and s.price_pence=l.price_pence and a.confirmed_at>now()-interval '30 days',false))
 || case when l.seller_id=auth.uid() then jsonb_build_object(
   'enabled',s.listing_id is not null,'eligible',public.buy_now_ready(l),
   'onboarded',p.stripe_onboarding_complete,'strikes',
   (select count(*) from public.buy_now_requests b where b.seller_id=l.seller_id and b.strike))
   else '{}'::jsonb end
 from public.listings l join public.profiles p on p.id=l.seller_id
 left join public.buy_now_settings s on s.listing_id=l.id and s.seller_id=l.seller_id
 left join public.listing_availability_confirmations a on a.listing_id=l.id and a.seller_id=l.seller_id
 where exists(select from public.buy_now_control where enabled and heartbeat>now()-interval '3 minutes')
   and l.id=p_listing and (public.listing_is_publicly_visible(l) or l.seller_id=auth.uid())
$$;

create function public.set_buy_now(p_listing uuid,p_enable boolean,p_price integer) returns void
language plpgsql security definer set search_path='' as $$
declare l public.listings;
begin
 select * into strict l from public.listings where id=p_listing and seller_id=auth.uid() for update;
 if p_enable is not true then
   delete from public.buy_now_settings where listing_id=l.id;
   return;
 end if;
 if public.buy_now_ready(l) is not true or p_price is distinct from l.price_pence then
   raise exception 'Check listing availability, price and payout setup';
 end if;
 perform public.confirm_listing_availability(l.id);
 insert into public.buy_now_settings values(l.id,l.seller_id,l.price_pence,now())
 on conflict(listing_id) do update set seller_id=excluded.seller_id, price_pence=excluded.price_pence,enabled_at=now();
end $$;

create function public.reserve_buy_now(p_listing uuid,p_buyer uuid,p_price integer,p_method public.order_type)
returns public.buy_now_requests language plpgsql security definer set search_path='' as $$
declare l public.listings; b public.buy_now_requests;
begin
 select * into strict l from public.listings where id=p_listing for update;
 perform 1 from public.profiles where id in (p_buyer,l.seller_id) order by id for update;
 if l.seller_id=p_buyer or (public.buy_now_status(l.id)->>'available')::boolean is not true
   or l.price_pence is distinct from p_price
   or not exists(select from public.profiles where id=p_buyer and not coalesce(is_suspended,false)
       and deleted_at is null and deletion_requested_at is null)
   or (p_method=any(public.get_listing_order_types(l.id))) is not true
   or (p_method='seller_delivery' and public.buyer_can_select_seller_delivery(l.id,p_buyer) is not true)
 then raise exception 'Buy Now unavailable'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_buyer::text,0));
 if (select count(*) from public.buy_now_requests where buyer_id=p_buyer
      and created_at>now()-interval '1 hour')>=5 then raise exception 'Too many checkouts'; end if;
 insert into public.buy_now_requests(listing_id,buyer_id,seller_id,method,price_pence,protection,seller_fee)
 values(l.id,p_buyer,l.seller_id,p_method,l.price_pence,public.calculate_buyer_protection_fee(l.price_pence),
        public.calculate_seller_service_fee(l.price_pence)) returning * into b;
 update public.listings set quantity_available=0,quantity_reserved=1,status='reserved',
   inventory_version=inventory_version+1 where id=l.id and quantity_available=1 and quantity_reserved=0;
 if not found then raise exception 'Stock unavailable'; end if;
 return b;
end $$;

create function public.my_buy_now() returns table(id uuid,title text,side text,state text,method public.order_type,
  price_pence integer,protection integer,seller_fee integer,deadline timestamptz,reason text,order_id uuid)
language sql stable security definer set search_path='' as $$
 select b.id,l.title::text,case when auth.uid()=b.seller_id then 'seller' else 'buyer' end,
   b.state,b.method,b.price_pence,b.protection,b.seller_fee,b.deadline,b.reason,b.order_id
 from public.buy_now_requests b join public.listings l on l.id=b.listing_id
 where auth.uid() in (b.seller_id,b.buyer_id)
 and (b.state='paid' or b.state in ('authorised','capturing','cancelling')
   or (b.state='checkout' and b.buyer_id=auth.uid())
   or (b.created_at>now()-interval '48 hours' and b.authorised_at is not null))
 order by b.created_at desc
$$;

-- Only the verified Stripe worker may authorise, settle or release a hold.
create function public.advance_buy_now(p_id uuid,p_action text,p_actor uuid default null,
 p_intent text default null,p_charge text default null,p_authorised timestamptz default null)
returns public.buy_now_requests language plpgsql security definer set search_path='' as $$
declare b public.buy_now_requests; l public.listings; strikes integer; pay uuid; ord uuid;
begin
 select * into strict b from public.buy_now_requests where id=p_id for update;
 if b.state in ('paid','cancelled') then return b; end if;
 select * into strict l from public.listings where id=b.listing_id for update;
 if p_action='authorise' and b.state='checkout' and p_intent is not null and p_authorised is not null then
   b.intent_id:=p_intent;
   b.authorised_at:=p_authorised;
   b.deadline:=p_authorised+interval '24 hours';
   b.state:='authorised';
   perform public.create_notification(b.seller_id,'buy_now_authorised','Confirm availability',
     'A buyer has authorised payment for '||l.title||'. Confirm within 24 hours. Do not hand over equipment until paid.','/hub');
 elsif p_action='confirm' and b.state='authorised' and b.seller_id=p_actor and now()<b.deadline then
   if l.price_pence<>b.price_pence or l.seller_id<>b.seller_id or l.quantity_reserved<>1 or l.status<>'reserved'
      or not exists(select from public.profiles where id=b.seller_id and stripe_onboarding_complete)
      or exists(select from public.profiles where id in (b.buyer_id,b.seller_id)
        and (is_suspended or deleted_at is not null or deletion_requested_at is not null))
   then raise exception 'Order not eligible for capture'; end if;
   b.state:='capturing';
 elsif p_action='decline' and b.state='authorised' and b.seller_id=p_actor and now()<b.deadline then
   b.state:='cancelling'; b.reason:='unavailable';
 elsif p_action='timeout' and b.state='authorised' and now()>=b.deadline then
   b.state:='cancelling'; b.reason:='timeout';
 elsif p_action='release' and (b.intent_id is null or b.intent_id=p_intent) then
   -- A verified cancellation, failed payment or expired session, never a redirect.
   b.state:='cancelled'; b.strike:=coalesce(b.reason='unavailable',false);
   update public.listings set quantity_available=quantity_available+1,quantity_reserved=quantity_reserved-1,
     status=case when b.strike then 'archived'::public.listing_status
       when status='reserved' then 'active'::public.listing_status else status end,
     inventory_version=inventory_version+1 where id=l.id and quantity_reserved=1;
   if not found then raise exception 'Inventory reconciliation required'; end if;
   if b.reason in ('timeout','unavailable') then
     delete from public.buy_now_settings where listing_id=l.id;
   end if;
   if b.strike then
     perform pg_advisory_xact_lock(hashtextextended(b.seller_id::text,1));
     select count(*)+1 into strikes from public.buy_now_requests where seller_id=b.seller_id and strike;
     if strikes>=3 then delete from public.buy_now_settings where seller_id=b.seller_id; end if;
     perform public.create_notification(b.seller_id,'buy_now_warning','Buy Now cancellation',
       case when strikes>=3 then 'Three cancellations. Buy Now is disabled. You can still accept offers.'
       else format('Strike %s of 3. Three cancellations disable Buy Now. No fee was charged.',strikes) end,'/hub');
   elsif b.reason='timeout' then
     perform public.create_notification(b.seller_id,'buy_now_timeout','Buy Now paused',
       'The confirmation deadline passed. Check your listing before enabling Buy Now again.','/hub');
   end if;
   if b.authorised_at is not null then
     perform public.create_notification(b.buyer_id,'buy_now_cancelled','Order cancelled',
       'No payment was collected. Your bank may take time to release the hold.','/hub');
   end if;
 elsif p_action='paid' and b.state='capturing' and b.intent_id=p_intent and p_charge is not null then
   if l.seller_id<>b.seller_id or l.quantity_reserved<>1 then raise exception 'Stock mismatch'; end if;
   insert into public.conversations(listing_id,buyer_id,seller_id)
    values(l.id,b.buyer_id,b.seller_id) on conflict(listing_id,buyer_id) do nothing;
   if not exists(select from public.conversations where listing_id=l.id and buyer_id=b.buyer_id and seller_id=b.seller_id)
    then raise exception 'Conversation mismatch'; end if;
   insert into public.payments(buy_now_id,listing_id,buyer_id,seller_id,amount_pence,quantity,
     listing_unit_price_pence,agreed_unit_price_pence,item_subtotal_pence,buyer_protection_fee_pence,
     buyer_total_pence,platform_fee_pence,seller_service_fee_pence,seller_net_pence,status,expires_at,
     stripe_checkout_session_id,stripe_payment_intent_id,stripe_charge_id)
   values(b.id,l.id,b.buyer_id,b.seller_id,b.price_pence,1,b.price_pence,b.price_pence,b.price_pence,
     b.protection,b.price_pence+b.protection,b.protection,b.seller_fee,b.price_pence-b.seller_fee,
     'pending',b.deadline,b.session_id,b.intent_id,p_charge) returning id into pay;
   insert into public.orders(buy_now_id,payment_id,listing_id,buyer_id,seller_id,amount_pence,quantity,
     listing_unit_price_pence,agreed_unit_price_pence,item_subtotal_pence,item_price_pence,buyer_protection_fee_pence,
     buyer_total_pence,platform_fee_pence,seller_service_fee_pence,seller_net_pence,order_type,fulfilment_status,
     payout_status,dispute_window_hours,protection_status,inventory_state,inventory_reserved_at)
   values(b.id,pay,l.id,b.buyer_id,b.seller_id,b.price_pence,1,b.price_pence,b.price_pence,b.price_pence,
     b.price_pence,b.protection,b.price_pence+b.protection,b.protection,b.seller_fee,b.price_pence-b.seller_fee,
     b.method,'awaiting_payment','not_due',24,'active','reserved',b.created_at) returning id into ord;
   perform public.transition_order_inventory_state(ord,'sold');
   update public.payments set status='paid',paid_at=now() where id=pay;
   update public.orders set fulfilment_status=public.initial_fulfilment_status_for_order_type(b.method)
     where id=ord;
   update public.offers set status='rejected' where listing_id=l.id and status='pending';
   delete from public.buy_now_settings where listing_id=l.id;
   b.state:='paid'; b.order_id:=ord;
 else raise exception 'Invalid Buy Now transition'; end if;
 update public.buy_now_requests set state=b.state,intent_id=b.intent_id,authorised_at=b.authorised_at,
   deadline=b.deadline,reason=b.reason,strike=b.strike,order_id=b.order_id,next_check=now()
 where id=b.id;
 return b;
end $$;

revoke execute on function public.buy_now_ready(public.listings),public.reserve_buy_now(uuid,uuid,integer,public.order_type),
 public.advance_buy_now(uuid,text,uuid,text,text,timestamptz),public.set_buy_now(uuid,boolean,integer),
 public.my_buy_now(),public.buy_now_status(uuid) from public,anon,authenticated;
grant execute on function public.reserve_buy_now(uuid,uuid,integer,public.order_type),
 public.advance_buy_now(uuid,text,uuid,text,text,timestamptz) to service_role;
grant execute on function public.buy_now_status(uuid) to authenticated,anon,service_role;
grant execute on function public.set_buy_now(uuid,boolean,integer),public.my_buy_now() to authenticated;

alter table public.buy_now_requests add column notice_stage integer not null default -1,
 add column paid_notified boolean not null default false;
create index buy_now_paid_notice on public.buy_now_requests(next_check) where state='paid' and not paid_notified;


-- An authorisation is not yet a payment, so protect both participants until settlement.
create function public.guard_buy_now_closure() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.buy_now_requests where old.id in (buyer_id,seller_id)
     and state not in ('cancelled','paid')) then
   raise exception 'Resolve pending Buy Now reservations before closing your account.';
 end if;
 return new;
end $$;
revoke execute on function public.guard_buy_now_closure() from public,anon,authenticated;
create trigger guard_buy_now_closure before update of deleted_at,deletion_requested_at on public.profiles
 for each row when ((old.deleted_at is null and new.deleted_at is not null) or
 (old.deletion_requested_at is null and new.deletion_requested_at is not null))
 execute function public.guard_buy_now_closure();

-- Don't carry price or fulfilment consent over to changed listings.
create function public.reset_buy_now_terms() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.buy_now_requests where listing_id=old.id and state not in ('cancelled','paid')) then
   raise exception 'Resolve the Buy Now reservation before changing listing terms.';
 end if;
 delete from public.buy_now_settings where listing_id=old.id;
 return new;
end $$;
revoke execute on function public.reset_buy_now_terms() from public,anon,authenticated;
create trigger reset_buy_now_terms after update on public.listings for each row
 when ((old.price_pence,old.seller_id,old.quantity_total,old.collection_available,old.courier_available,
 old.seller_delivery_radius_miles,old.delivery_notes,old.latitude,old.longitude) is distinct from
 (new.price_pence,new.seller_id,new.quantity_total,new.collection_available,new.courier_available,
 new.seller_delivery_radius_miles,new.delivery_notes,new.latitude,new.longitude))
 execute function public.reset_buy_now_terms();
