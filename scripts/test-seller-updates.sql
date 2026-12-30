-- Run with psql in an EMPTY, disposable PostgreSQL database only.
\set ON_ERROR_STOP on
begin;
create role service_role bypassrls;
create role anon;
create role authenticated;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create table public.profiles(id uuid,stripe_onboarding_complete boolean,is_suspended boolean,deleted_at timestamptz,deletion_requested_at timestamptz);
create table public.listings(id uuid,seller_id uuid,price_pence int,quantity_total int,quantity_available int,quantity_reserved int,source text,created_at timestamptz);
create table public.buy_now_control(enabled boolean,heartbeat timestamptz);
create table public.buy_now_requests(seller_id uuid,strike boolean);
create table public.buy_now_settings(seller_id uuid);
create function public.listing_has_images(uuid) returns boolean language sql as $$select true$$;
create function public.listing_is_publicly_visible(public.listings) returns boolean language sql as $$select true$$;
create function public.buy_now_ready(public.listings) returns boolean language sql as $$select stripe_onboarding_complete from public.profiles where id=$1.seller_id$$;
\ir ../supabase/migrations/20261230160923_seller_updates.sql
set test.uid='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
insert into auth.users values(auth.uid(),'a@example.test',null,'{"provider":"email"}','{"seller_updates":"seller_updates_v1"}'),
('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb','b@example.test',now(),'{"provider":"email"}','{}');
insert into public.profiles values(auth.uid(),false,false,null,null);
insert into public.listings values(gen_random_uuid(),auth.uid(),5000,1,1,0,'manual',now());
insert into public.buy_now_control values(true,now());
do $$begin
  assert not (public.seller_update_state()->>'enabled')::boolean;
  assert not has_function_privilege('anon','public.seller_update_state()','execute');
  assert not has_function_privilege('anon','public.set_my_seller_updates(boolean)','execute');
  assert not has_function_privilege('anon','public.my_buy_now_announcement()','execute');
  assert not has_table_privilege('authenticated','public.seller_email_choices','select');
  assert not has_table_privilege('authenticated','public.seller_email_choices','insert');
  assert public.my_buy_now_announcement()->>'ready'='false';
end$$;
update auth.users set email_confirmed_at=now() where id=auth.uid();
update public.profiles set stripe_onboarding_complete=true;
set role authenticated;
do $$begin
  assert public.my_buy_now_announcement()->>'ready'='true';
  assert (public.seller_update_state()->>'enabled')::boolean;
  assert not public.set_my_seller_updates(false);
  assert not (public.seller_update_state()->>'enabled')::boolean;
  assert public.set_my_seller_updates(true);
  assert (public.seller_update_state()->>'enabled')::boolean;
end$$;
set test.uid='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
do $$begin
  assert not (public.seller_update_state()->>'enabled')::boolean;
  assert public.my_buy_now_announcement() is null;
end$$;
reset role;
update auth.users set raw_user_meta_data='{"seller_updates":"seller_updates_v1"}' where id=auth.uid();
do $$begin assert not (public.seller_update_state()->>'enabled')::boolean; end$$;
set test.uid='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update auth.users set email='new@example.test' where id=auth.uid();
insert into public.buy_now_settings values(auth.uid());
do $$begin
  assert not (public.seller_update_state()->>'enabled')::boolean;
  assert public.my_buy_now_announcement() is null;
  assert (select count(*) from public.seller_email_choices)=4;
end$$;
do $$begin
  assert not has_function_privilege('authenticated','public.record_seller_update_events(jsonb)','execute');
  assert not has_function_privilege('anon','public.record_seller_update_events(jsonb)','execute');
  assert public.set_my_seller_updates(true);
end$$;
create function pg_temp.event(kind text, eid text) returns void language sql as $$
  select public.record_seller_update_events(jsonb_build_array(jsonb_build_object(
    'event_id',eid,'address_key',encode(sha256(convert_to('new@example.test','UTF8')),'hex'),
    'kind',kind,'occurred_at',clock_timestamp())))
$$;
set role service_role;
select pg_temp.event('group_unsubscribe','a');
select pg_temp.event('group_unsubscribe','a');
reset role;
do $$begin
  assert (select count(*) from public.seller_update_events)=1;
  assert public.seller_update_state()='{"blocked":true,"enabled":false}'::jsonb;
  begin
    perform public.set_my_seller_updates(true);
    raise exception 'unexpected opt-in';
  exception when raise_exception then
    if sqlerrm <> 'Email updates are suppressed' then raise; end if;
  end;
end$$;
select pg_temp.event('group_resubscribe','b');
do $$begin
  assert public.seller_update_state()='{"blocked":false,"enabled":false}'::jsonb;
  assert public.set_my_seller_updates(true);
end$$;
select pg_temp.event('unsubscribe','c');
select pg_temp.event('group_resubscribe','d');
do $$begin
  assert public.seller_update_state()='{"blocked":true,"enabled":false}'::jsonb;
end$$;
set test.uid='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
do $$begin assert public.seller_update_state()='{"blocked":false,"enabled":false}'::jsonb; end$$;
rollback;
