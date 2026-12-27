import { isActivePublicListingCandidate } from './listingDiscoveryEligibility.js'

export const DIRECTORY_PATH = '/browse/all'
export const DIRECTORY_TITLE = 'All gym equipment listings by category'
export const DIRECTORY_DESCRIPTION = 'Compare available gym equipment by category and price, or return to Browse to filter by brand and distance.'

const prices = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })

export function listingDirectoryGroups(listings) {
  const groups = new Map()
  const seen = new Set()
  for (const row of listings) {
    if (!isActivePublicListingCandidate(row) || seen.has(row.slug)) continue
    seen.add(row.slug)
    const name = row.category?.name || 'Other'
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push({
      path: '/listings/' + row.slug,
      title: row.title?.trim() || name,
      price: row.price_pence == null ? '' : prices.format(row.price_pence / 100).replace(/\.00$/, ''),
    })
  }
  return Array.from(groups, ([name, items]) => ({
    name,
    items: items.sort((a, b) => a.title.localeCompare(b.title, 'en-GB') || a.path.localeCompare(b.path)),
  })).sort((a, b) => a.name.localeCompare(b.name, 'en-GB'))
}
