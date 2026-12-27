import assert from 'node:assert/strict'
import { BUY_LOCATION_HUBS, buildBuyUsedGymEquipmentSeoDocument, selectBuyHubListings } from '../src/lib/buyUsedGymEquipmentPage.js'
import { LOCATION_SLUGS } from '../src/lib/locations.js'
import { brandCategoryLinks, brandInventoryHref, selectBrandInventory } from '../src/lib/brandListingDiscovery.js'
import { buildBrandPayloadFromProducts, buildBrandPageSeoDocument } from '../src/lib/seoCataloguePrerender.js'
import { buildRefurbishedCommercialGymEquipmentSeoDocument } from '../src/lib/refurbishedCommercialGymEquipmentPage.js'
import { buildRefurbishedHomeGymEquipmentSeoDocument } from '../src/lib/refurbishedHomeGymEquipmentPage.js'

const row = (i, brand = 'NordicTrack', slug = 'treadmill') => ({
  id: String(i), slug: 'item-' + i, brand, status: 'active', title: 'Machine ' + i,
  created_at: new Date(Date.UTC(2026, 10, 30 - i)).toISOString(),
  category: { name: slug, slug }, price_pence: 25000, quantity_available: 1,
})
const blocked = [
  { seller_is_suspended: true }, { seller_deleted_at: '2026-01-01' }, { quantity_available: 0 },
  { status: 'draft' }, { status: 'sold' }, { is_test_data: true },
  { id: 'd73e64f8-3e21-48e3-b22c-5be9ee3c61e4' },
].map((fields, i) => ({ ...row(-i - 1), ...fields }))
const stock = [...blocked, ...Array.from({ length: 14 }, (_, i) => row(i)),
  row(15, 'Concept2', 'rowers'), row(16, 'NordicTrack', 'spin-bikes'), row(17, 'Technogym', 'benches')]
const picks = selectBuyHubListings(stock)
assert.equal(picks.length, 12)
assert.equal(new Set(picks.map(x => x.category.slug)).size, 4)
assert.equal(new Set(picks.map(x => x.brand)).size, 3)
assert.deepEqual(selectBuyHubListings(stock.slice().reverse()), picks)
assert.deepEqual(selectBuyHubListings(picks), picks)
assert.deepEqual(selectBuyHubListings(blocked), [])
assert.deepEqual(BUY_LOCATION_HUBS.map(x => x.to).sort(), LOCATION_SLUGS.map(s => '/listings/' + s).sort())
const buy = buildBuyUsedGymEquipmentSeoDocument({ listings: stock })
for (const x of picks) assert.ok(buy.bodyHtml.includes('href="/listings/' + x.slug + '"'))
for (const hub of BUY_LOCATION_HUBS) assert.ok(buy.bodyHtml.includes('href="' + hub.to + '"'))

const aliases = [row(20, 'Schwinn Fitness', 'spin-bikes'), row(21, 'Schwinn', 'crosstrainers')]
const payload = buildBrandPayloadFromProducts('schwinn', [
  { brand: 'Schwinn', status: 'approved', equipment_type: 'Bike', canonical_product_name: 'Demo' },
], 0, { listings: [...stock, ...aliases] })
assert.deepEqual(payload.listings, aliases)
assert.equal(payload.brand.listingCount, 2)
const params = new URL(brandInventoryHref('Schwinn', aliases), 'https://www.equipd.co.uk').searchParams
assert.deepEqual(params.getAll('brand'), ['Schwinn', 'Schwinn Fitness'])
const doc = buildBrandPageSeoDocument(payload)
assert.ok(doc.bodyHtml.includes('brand=Schwinn%20Fitness&amp;category=spin-bikes'))
assert.ok(doc.bodyHtml.includes('href="/listings/item-20"'))
assert.equal(brandCategoryLinks(aliases.slice(0, 1)).length, 0)
assert.deepEqual(selectBrandInventory('nordictrack', blocked), [])
assert.deepEqual(selectBrandInventory('schwinn', stock), [])
for (const [build, rating] of [[buildRefurbishedHomeGymEquipmentSeoDocument, 'home_use'],
  [buildRefurbishedCommercialGymEquipmentSeoDocument, 'full_commercial']]) {
  const listings = ['RRP £1,395 refurbished.', 'Refurbished prices are £795', 'Not refurbished', 'Fully refurbished']
    .map((description, i) => ({ ...row(i), rating, description }))
  const html = build({ listings }).bodyHtml
  assert.ok(html.includes('/listings/item-3'))
  assert.doesNotMatch(html, /\/listings\/item-[012]/)
}
console.log('PASS: Phase 2A.1 eligibility, diversity, city links, brand aliases and refurbished evidence')
