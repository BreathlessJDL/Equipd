import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { QA_CAROUSEL_REVIEWS as seeds } from './qa-carousel-reviews-data.mjs'
import { isHistoricalQaListingId, isQaCarouselReviewId } from '../supabase/functions/_shared/historicalQaListings.js'
import { isEligiblePublicUrl } from '../supabase/functions/_shared/indexNowCore.js'
import { isListingEligibleForPrerender, isListingPubliclyReadableCandidate } from '../src/lib/listingDiscoveryEligibility.js'
import { buildListingPageSeo } from '../src/lib/listingPageSeo.js'
import { buildListingSitemapEntries } from '../src/lib/listingSitemap.js'
import { fetchPublicReadableListingBySlug } from '../src/lib/listingPrerenderData.js'

const stripeTest = { listingId: 'd73e64f8-3e21-48e3-b22c-5be9ee3c61e4', listingSlug: 'stripe-live-test-054620b0' }
const fixtures = [...seeds, stripeTest]
const now = new Date().toISOString()
const controlId = 'f4f4f4f4-0006-4006-8006-000000000015'
const base = { published_at: now, source: 'manual', is_test_data: false, quantity_available: 1 }
assert.equal(new Set(seeds.map(s => s.listingId)).size, 20)
for (const status of ['sold', 'active']) {
  const control = { ...base, id: controlId, slug: 'qa-carousel-seed-21-concept2-bikeerg',
    status, sold_at: status === 'sold' ? now : null }
  const listings = fixtures.map(s => ({ ...control, id: s.listingId, slug: s.listingSlug }))
  for (const listing of listings) {
    assert.ok(isHistoricalQaListingId(listing.id))
    assert.equal(isListingPubliclyReadableCandidate(listing), false)
    assert.equal(isListingEligibleForPrerender(listing), false)
    assert.equal(buildListingPageSeo({ listing }).robotsContent, 'noindex, follow')
    assert.equal(isEligiblePublicUrl('https://www.equipd.co.uk/listings/' + listing.slug), false)
    const query = {
      from() { return this }, select() { return this }, eq() { return this },
      async maybeSingle() { return { data: listing } },
    }
    assert.equal(await fetchPublicReadableListingBySlug(query, listing.slug), null)
  }
  assert.ok(isListingPubliclyReadableCandidate({ ...control, title: 'Stripe live test', slug: 'stripe-live-test-other' }))
  assert.equal(isListingPubliclyReadableCandidate(control), true)
  assert.equal(isListingEligibleForPrerender(control), true)
  assert.ok(isEligiblePublicUrl('https://www.equipd.co.uk/listings/' + control.slug))
  assert.deepEqual(buildListingSitemapEntries([...listings, control]), buildListingSitemapEntries([control]))
  assert.equal(buildListingSitemapEntries([control]).length, 1)
}
assert.ok(seeds.every(s => isQaCarouselReviewId(s.reviewId)))
assert.equal(isQaCarouselReviewId('f4f4f4f4-0005-4005-8005-000000000015'), false)
console.log('All 21 fixtures excluded and adjacent controls retained')

// Optional path to a local PGlite module. This database exists only in memory.
if (process.argv[2]) {
  const { PGlite } = await import(pathToFileURL(process.argv[2]).href)
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create type listing_status as enum ('sold','active','draft');
      create type listing_source as enum ('manual','import');
      create table listings(id uuid primary key, status listing_status, title text, source listing_source default 'manual',
        quantity_available int default 1, seller_id uuid, published_at timestamptz default now(),
        sold_at timestamptz default now(), is_test_data boolean default false);
      create table orders(id uuid,listing_id uuid,buyer_id uuid);
      create table reviews(id uuid,order_id uuid,reviewer_user_id uuid,rating int,review_text text,created_at timestamptz);
      create function listing_has_images(uuid) returns boolean language sql as 'select false';
      create function seller_is_hidden_from_public_marketplace(uuid) returns boolean language sql as 'select $1 is not null';
    `)
    await db.exec(readFileSync('supabase/migrations/20261227170000_exclude_qa_carousel_listings.sql', 'utf8'))
    for (const seed of fixtures) {
      await db.query("insert into listings(id,status,title) values($1,'sold','fixture')", [seed.listingId])
      await db.query('insert into orders values($1,$2,$3)', [seed.orderId ?? seed.listingId, seed.listingId, seed.buyerId ?? null])
      await db.query('insert into reviews(id,order_id,created_at) values($1,$2,now())', [seed.reviewId ?? seed.listingId, seed.orderId ?? seed.listingId])
    }
    await db.exec(`
      insert into listings(id,status,title) values ('${controlId}','sold','sold control'),(gen_random_uuid(),'active','active control');
      insert into listings(id,status,seller_id) values (gen_random_uuid(),'active',gen_random_uuid());
      insert into orders(id,listing_id) values(gen_random_uuid(),'${controlId}');
      insert into reviews(id,order_id,created_at) select gen_random_uuid(),id,now()-interval '1 day' from orders where listing_id='${controlId}';
      alter table listings enable row level security;
      grant select on listings to anon, authenticated;
      create policy public_read on listings for select using (listing_is_publicly_readable(listings));
    `)
    for (const status of ['sold', 'active']) {
      if (status === 'active') await db.exec("update listings set status='active' where title='fixture'")
      for (const role of ['anon', 'authenticated']) {
        await db.exec('set role ' + role)
        assert.deepEqual((await db.query('select title from listings order by title')).rows,
          [{ title: 'active control' }, { title: 'sold control' }])
        assert.deepEqual((await db.query('select listing_title from get_recent_reviews_for_homepage(1)')).rows,
          [{ listing_title: 'sold control' }])
        await db.exec('reset role')
      }
    }
    assert.equal((await db.query('select count(*)::int n from orders join listings on listing_id=listings.id join reviews on order_id=orders.id')).rows[0].n, 22)
    console.log('Isolated SQL visibility, review ordering and history passed')
  } finally {
    await db.close()
  }
}
