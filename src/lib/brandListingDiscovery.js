import { POPULAR_CATEGORY_NAV_ITEMS } from './popularCategoryNav.js'
import { getBrandSlug, getBrowseBrandFilterHref } from './brandCatalogueCore.js'
import { isActivePublicListingCandidate } from './listingDiscoveryEligibility.js'

export const BRAND_CANDIDATE_LIMIT = 36

// Use the exact stored values. Browse accepts repeated brand parameters.
export function brandInventoryHref(displayName, listings) {
  const names = [...new Set(listings.map(row => row.brand).filter(Boolean))].sort()
  if (!names.length) return getBrowseBrandFilterHref(displayName)
  return '/browse?' + names.map(name => 'brand=' + encodeURIComponent(name)).join('&')
}

function categoryGroups(rows) {
  const groups = new Map()
  for (const row of rows) {
    const slug = row.category?.slug || 'other'
    if (!groups.has(slug)) groups.set(slug, [])
    groups.get(slug).push(row)
  }
  return [...groups.values()].sort((a, b) => b.length - a.length)
}

// Allocate preview slots according to stock, keeping the newest item first
// within each type. Both the server and React use the same bounded pool.
export function selectBrandInventory(slug, listings) {
  const rows = listings
    .filter(row => row?.brand && getBrandSlug(row.brand) === slug && isActivePublicListingCandidate(row))
    .sort((a, b) => Date.parse(b.created_at || b.published_at || 0)
      - Date.parse(a.created_at || a.published_at || 0) || a.slug.localeCompare(b.slug))
  const groups = categoryGroups(rows.slice(0, BRAND_CANDIDATE_LIMIT))
  const ranked = groups.flatMap(group => group.map((row, i) => ({
    row, priority: group.length / (i + 1),
  })))
  ranked.sort((a, b) => b.priority - a.priority)
  return ranked.map(entry => entry.row)
}

export function brandCategoryLinks(listings) {
  const groups = categoryGroups(listings.filter(row => row.category?.slug && row.category.name
    && row.category.slug !== 'other' && row.brand))
  if (groups.length < 2) return []
  return groups.slice(0, 4).map(group => {
    const { slug, name } = group[0].category
    return {
      label: POPULAR_CATEGORY_NAV_ITEMS.find(item => item.slug === slug)?.label || name,
      href: brandInventoryHref(group[0].brand, group) + '&category=' + encodeURIComponent(slug),
    }
  })
}
