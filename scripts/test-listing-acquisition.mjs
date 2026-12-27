import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { EQUIPD_SITE_ORIGIN } from '../src/lib/brandCatalogueCore.js'
import { DIRECTORY_PATH, listingDirectoryGroups } from '../src/lib/listingDirectory.js'
import { buildListingDirectoryDocument } from '../src/lib/browsePageSeo.js'
import { buildListingPageSeoTitle } from '../src/lib/listingPageSeo.js'
import { rankSimilarListingCandidates } from '../src/lib/listingDiscovery.js'

const sample = { id: '1', status: 'active', title: 'Kettlebells', slug: 'kettlebells', category: { name: 'Other' } }
assert.equal(buildListingPageSeoTitle(sample), 'Used Kettlebells for Sale')
assert.equal(buildListingPageSeoTitle({ ...sample, brand: 'Other', model: 'N/A', title: 'E-fit EMS' }), 'Used E-fit EMS for Sale')
assert.equal(buildListingPageSeoTitle({
  ...sample, title: 'BodyCraft HFT Multi Gym - £500 ONO', brand: 'BodyCraft', model: '*', category: { name: 'Multi-gyms' },
}), 'Used BodyCraft HFT Multi Gym for Sale')
assert.equal(buildListingPageSeoTitle({ ...sample, title: 'Kettlebells' }, { sold: true }), 'Sold Kettlebells')

assert.equal(buildListingPageSeoTitle({ ...sample, brand: 'Concept2', title: 'Concept 2 RowErg – RRP £990' }), 'Used Concept 2 RowErg for Sale')
assert.equal(buildListingPageSeoTitle({ ...sample, title: 'Exercise bike RRP £4170 // Reduced' }), 'Used Exercise bike for Sale')

const excluded = [
  { status: 'draft' }, { status: 'sold' }, { is_test_data: true }, { seller_deleted_at: '2026-01-01' },
  { seller_is_suspended: true }, { seller_is_hidden_from_marketplace: true }, { quantity_available: 0 },
  { source: 'import', listing_images: [] },
].map((fields, i) => ({ ...sample, slug: 'excluded-' + i, ...fields }))
const listings = [sample, ...excluded, sample, { ...sample, slug: 'bike', title: 'A & B <Bike>' }]
const doc = buildListingDirectoryDocument(listings)
assert.equal(listingDirectoryGroups(listings)[0].items.length, 2)
assert.doesNotMatch(doc.bodyHtml, /excluded-/)
assert.match(doc.bodyHtml, /A &amp; B &lt;Bike&gt;/)
assert.match(buildListingDirectoryDocument([]).bodyHtml, /No listings available/)

const peer = (id, day) => ({ ...sample, id, category_id: 'weights', created_at: '2026-01-0' + day })
const candidates = [peer('recent', 5), peer('older', 1), peer('previous', 2), { ...peer('exact', 4), equipment_product_id: 'abc' }]
const context = { categoryId: 'weights', createdAt: '2026-01-03', equipmentProductId: 'abc' }
assert.deepEqual(rankSimilarListingCandidates(candidates, context).map(x => x.id), ['exact', 'previous', 'older', 'recent'])
assert.equal(rankSimilarListingCandidates(candidates, { ...context, createdAt: '2025-01-01' })[1].id, 'recent')

if (process.argv.includes('--built')) {
  const read = path => readFileSync('dist' + path + '/index.html', 'utf8')
  const anchors = html => Array.from(html.matchAll(/<a\s[^>]*href="([^"]+)"/gi), m => m[1])
  const manifest = JSON.parse(readFileSync('dist/seo-prerender-manifest.json', 'utf8'))
  const sitemap = readFileSync('dist/sitemap.xml', 'utf8')
  const routes = manifest.routes.filter(route => route.type === 'listing')
  const active = new Set(routes.filter(route => route.listingStatus === 'active').map(route => route.path))
  assert.equal(active.size, manifest.generatedListingStates.active)
  assert.ok(anchors(read('')).includes('/browse'), 'Homepage must link to Browse')
  assert.ok(anchors(read('/browse')).includes(DIRECTORY_PATH), 'Browse must link to the directory')
  const directory = anchors(read(DIRECTORY_PATH)).filter(path => path.startsWith('/listings/'))
  assert.deepEqual(new Set(directory), active, 'Every active listing must be linked, with no sold or unknown listings')
  assert.equal(directory.length, active.size, 'Duplicate directory link')
  const recommended = new Set()
  for (const path of [DIRECTORY_PATH, ...routes.map(route => route.path)]) {
    const html = read(path)
    const canonical = Array.from(html.matchAll(/<link rel="canonical" href="([^"]+)"/g), m => m[1])
    assert.deepEqual(canonical, [EQUIPD_SITE_ORIGIN + path], path)
    assert.ok(sitemap.includes('<loc>' + EQUIPD_SITE_ORIGIN + path + '</loc>'), 'Missing sitemap URL ' + path)
    if (path === DIRECTORY_PATH) continue
    const title = html.match(/<title>(.*?)<\/title>/)?.[1]
    assert.ok(title, path)
    assert.doesNotMatch(title, /^(Used|Sold) (Other|N\/A|Unknown)\b|\bOther for Sale\b|^(Used|Sold) \*+ for Sale/i, path)
    const related = html.match(/<section id="listing-similar-listings"[^>]*>([\s\S]*?)<\/section>/)?.[1]
    for (const url of anchors(related || '')) {
      assert.ok(active.has(url) && url !== path, 'Invalid recommendation ' + path + ' -> ' + url)
      recommended.add(url)
    }
  }
  console.log('Verified canonical URLs for', routes.length, 'listings. Directory links:', active.size, 'Recommended:', recommended.size)
}
console.log('PASS: listing acquisition')
