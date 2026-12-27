-- Append-only delivery evidence. Never change send status or trigger email retries.
create table public.sendgrid_delivery_events (
  event_id text primary key check (length(event_id) between 1 and 512),
  log_id uuid not null references public.transactional_email_log(id) on delete cascade,
  outcome text not null check (outcome in ('processed','deferred','delivered','bounce','blocked','dropped')),
  occurred_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index sendgrid_delivery_log_idx on public.sendgrid_delivery_events(log_id, occurred_at desc);
alter table public.sendgrid_delivery_events enable row level security;
revoke all on public.sendgrid_delivery_events from public, anon, authenticated, service_role;
grant select, insert on public.sendgrid_delivery_events to service_role;

create function public.record_sendgrid_delivery(events jsonb)
returns void language sql security invoker set search_path = '' as $$
  insert into public.sendgrid_delivery_events(event_id, log_id, outcome, occurred_at)
  select e.event_id, e.log_id, e.outcome, e.occurred_at
  from jsonb_to_recordset(events) as e(event_id text, log_id uuid, outcome text, occurred_at timestamptz)
  join public.transactional_email_log l on l.id = e.log_id
  where l.template_key in ('message_received', 'offer_received', 'counter_offer_received')
  on conflict (event_id) do nothing;
$$;
revoke all on function public.record_sendgrid_delivery(jsonb) from public, anon, authenticated;
grant execute on function public.record_sendgrid_delivery(jsonb) to service_role;

-- One row per notification, including accepted sends with no provider evidence.
create view public.marketplace_email_delivery with (security_invoker = true) as
select l.id, l.template_key, l.created_at, l.sent_at, l.status as send_status,
       coalesce(d.outcome, 'unknown') as delivery_status, d.occurred_at as last_event_at
from public.transactional_email_log l
left join lateral (
  select e.outcome, e.occurred_at
  from public.sendgrid_delivery_events e
  where e.log_id = l.id
  order by (e.outcome not in ('processed','deferred')) desc,
           e.occurred_at desc,
           case e.outcome when 'processed' then 0 when 'delivered' then 1 else 2 end desc,
           e.event_id desc
  limit 1
) d on true
where l.template_key in ('message_received','offer_received','counter_offer_received');
revoke all on public.marketplace_email_delivery from public, anon, authenticated, service_role;
grant select on public.marketplace_email_delivery to service_role;
