-- Isolated database only, runs inside the runner's rollback transaction.
do $$
declare
 seller uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
 category uuid:=gen_random_uuid(); item uuid; b public.buy_now_requests; i integer;
begin
 assert current_database()='equipd_inventory_stage1_test';
 assert not has_function_privilege('authenticated','public.advance_buy_now(uuid,text,uuid,text,text,timestamptz)','EXECUTE');
 assert not has_function_privilege('anon','public.set_buy_now(uuid,boolean,integer)','EXECUTE');
 update public.buy_now_control set enabled=true,heartbeat=now();
 perform set_config('request.jwt.claim.role','service_role',true);
 insert into auth.users(id,email,role,aud,created_at,updated_at)
 select x,x::text||'@example.test','authenticated','authenticated',now(),now() from unnest(array[seller,buyer,other]) x;
 insert into public.profiles(id,display_name) select x,'Test' from unnest(array[seller,buyer,other]) x on conflict do nothing;
 insert into public.categories(id,name,slug,sort_order) values(category,'Test',category::text,999);
 perform set_config('request.jwt.claim.sub',seller::text,true);
 for i in 1..6 loop
   item:=gen_random_uuid();
   insert into public.listings(id,seller_id,category_id,slug,title,price_pence,condition,status,source,
    collection_available,courier_available,quantity_total,quantity_available,quantity_reserved,quantity_sold)
   values(item,seller,category,item::text,'Test treadmill',50000,'good','active','manual',true,false,1,1,0,0);
   insert into public.listing_images(listing_id,storage_path) values(item,item::text||'.jpg');
   assert not (public.buy_now_status(item)->>'available')::boolean;
   if i=1 then
     assert not (public.buy_now_status(item)->>'eligible')::boolean;
     update public.profiles set stripe_onboarding_complete=true,stripe_account_id='acct_test' where id=seller;
   end if;
   if i=6 then
     assert not (public.buy_now_status(item)->>'eligible')::boolean;
     exit;
   end if;
   perform public.set_buy_now(item,true,50000);
   update public.listing_availability_confirmations set confirmed_at=now()-interval '31 days' where listing_id=item;
   assert not (public.buy_now_status(item)->>'available')::boolean;
   perform public.confirm_listing_availability(item);
   assert (public.buy_now_status(item)->>'available')::boolean;
   update public.buy_now_control set heartbeat=now()-interval '4 minutes';
   assert public.buy_now_status(item) is null;
   update public.buy_now_control set heartbeat=now();
   b:=public.reserve_buy_now(item,buyer,50000,'collection');
   begin
     update public.profiles set deletion_requested_at=now() where id=buyer;
     raise exception 'Allowed closure during hold' using errcode='XX000';
   exception when raise_exception then null; end;
   begin
     update public.listings set price_pence=60000 where id=item;
     raise exception 'Changed price during hold' using errcode='XX000';
   exception when raise_exception then null; end;
   assert b.protection=2500 and b.seller_fee=1000;
   begin
     perform public.reserve_buy_now(item,other,50000,'collection');
     raise exception 'Double reservation' using errcode='XX000';
   exception when raise_exception then null; end;
   update public.buy_now_requests set session_id='cs_test_'||i where id=b.id;
   b:=public.advance_buy_now(b.id,'authorise',null,'pi_test_'||i,null,now());
   assert b.deadline=now()+interval '24 hours';
   assert not exists(select from public.payments where buy_now_id=b.id);
   begin
     perform public.advance_buy_now(b.id,'confirm',buyer);
     raise exception 'Wrong actor' using errcode='XX000';
   exception when raise_exception then null; end;
   if i=1 then
     insert into public.conversations(listing_id,buyer_id,seller_id) values(item,buyer,seller);
     perform public.advance_buy_now(b.id,'confirm',seller);
     b:=public.advance_buy_now(b.id,'paid',null,b.intent_id,'ch_test');
     perform public.advance_buy_now(b.id,'paid',null,b.intent_id,'ch_test');
     assert (select count(*)=1 from public.orders where buy_now_id=b.id and inventory_state='sold');
     assert (select count(*)=1 from public.payments where buy_now_id=b.id and status='paid' and buyer_total_pence=52500);
     assert exists(select from public.orders_client where id=b.order_id and offer_id is null);
     assert (select count(*)=1 from public.conversations where listing_id=item);
   else
     if i=2 then
       update public.buy_now_requests set deadline=now() where id=b.id;
       perform public.advance_buy_now(b.id,'timeout');
     else
       perform public.advance_buy_now(b.id,'decline',seller);
     end if;
     perform public.advance_buy_now(b.id,'release',null,b.intent_id);
     perform public.advance_buy_now(b.id,'release',null,b.intent_id);
     assert (select quantity_reserved=0 from public.listings where id=item);
     assert (select count(*)=i-2 from public.buy_now_requests where seller_id=seller and strike);
   end if;
 end loop;
end $$;
