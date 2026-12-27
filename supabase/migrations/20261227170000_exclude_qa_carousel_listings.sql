-- Exclude the July Stripe live test and the 20 IDs from scripts/qa-carousel-reviews-data.mjs.
-- UUID suffixes are hexadecimal. Keep the immutable test marker and all history intact.
-- Replace existing predicates in place, retaining grants and owner/counterparty/admin policies.
-- The homepage review RPC is a definer, so it also needs the exclusion before LIMIT.
create or replace function public.listing_is_publicly_visible(
  p_listing public.listings
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_listing.id <> 'd73e64f8-3e21-48e3-b22c-5be9ee3c61e4'::uuid
    and p_listing.id not between 'f4f4f4f4-0006-4006-8006-000000000001'::uuid
      and 'f4f4f4f4-0006-4006-8006-000000000014'::uuid
    and not coalesce(p_listing.is_test_data, false)
    and p_listing.status = 'active'::public.listing_status
    and p_listing.quantity_available > 0
    and (
      p_listing.source is distinct from 'import'::public.listing_source
      or public.listing_has_images(p_listing.id)
    )
    and not public.seller_is_hidden_from_public_marketplace(p_listing.seller_id);
$$;

create or replace function public.listing_is_publicly_readable(
  p_listing public.listings
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_listing.id <> 'd73e64f8-3e21-48e3-b22c-5be9ee3c61e4'::uuid
    and p_listing.id not between 'f4f4f4f4-0006-4006-8006-000000000001'::uuid
      and 'f4f4f4f4-0006-4006-8006-000000000014'::uuid
    and not public.seller_is_hidden_from_public_marketplace(p_listing.seller_id)
    and not coalesce(p_listing.is_test_data, false)
    and (
      public.listing_is_publicly_visible(p_listing)
      or (
        p_listing.status = 'sold'::public.listing_status
        and p_listing.published_at is not null
        and p_listing.sold_at is not null
        and (
          p_listing.source is distinct from 'import'::public.listing_source
          or public.listing_has_images(p_listing.id)
        )
      )
    );
$$;

create or replace function public.get_recent_reviews_for_homepage(p_limit int default 8)
returns table (
  id uuid,
  order_id uuid,
  reviewer_user_id uuid,
  rating int,
  review_text text,
  created_at timestamptz,
  listing_title text,
  is_buyer_reviewer boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id,
    r.order_id,
    r.reviewer_user_id,
    r.rating,
    r.review_text,
    r.created_at,
    l.title as listing_title,
    (r.reviewer_user_id = o.buyer_id) as is_buyer_reviewer
  from public.reviews r
  inner join public.orders o on o.id = r.order_id
  inner join public.listings l on l.id = o.listing_id
  where l.id <> 'd73e64f8-3e21-48e3-b22c-5be9ee3c61e4'::uuid
    and l.id not between 'f4f4f4f4-0006-4006-8006-000000000001'::uuid
      and 'f4f4f4f4-0006-4006-8006-000000000014'::uuid
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 8), 20));
$$;

-- Keep the existing RPC audience explicit even when provisioning a fresh database.
revoke all on function public.get_recent_reviews_for_homepage(int) from public;
grant execute on function public.get_recent_reviews_for_homepage(int) to anon, authenticated;
