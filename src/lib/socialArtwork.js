import { isActivePublicListingCandidate } from './listingDiscoveryEligibility.js'

export const formats = ['instagram', 'tiktok-1', 'tiktok-2', 'tiktok-3']
const filePattern = /^[a-zA-Z0-9_-]{1,100}\.(?:jpe?g|webp|png)$/i

export function validRequest({ slug, photo, price, format }) {
  return [slug, photo, price, format].every(value => typeof value === 'string') &&
    /^[a-z0-9-]{1,180}$/.test(slug) && filePattern.test(photo) &&
    /^[1-9]\d{0,8}$/.test(price) && (formats.includes(format) || format === 'tiktok.mp4')
}

// Only a public town and equipment identifiers. Never fall back to free-form addresses or descriptions.
function label(value, limit) {
  const text = String(value ?? '').trim().replace(/ +/g, ' ')
  return text.length <= limit && /^[\p{L}\d +&()'’./-]+$/u.test(text) &&
    !/\d{7}|https?|www\.|\.co\b/i.test(text) ? text : ''
}

export function artworkData(row, query, now = Date.now()) {
  if (!validRequest(query) || !isActivePublicListingCandidate(row) ||
    row.slug !== query.slug || row.source === 'import' || row.quantity_reserved > 0 ||
    row.price_pence !== Number(query.price)) return null
  const age = now - Date.parse(row.published_at || row.created_at)
  if (!(age >= 0 && age < 30 * 86400000)) return null

  const matches = row.listing_images?.filter(({ storage_path: path }) =>
    typeof path === 'string' && path.endsWith('/' + query.photo) &&
    /^([a-zA-Z0-9_-]+\/){1,3}[^/]+$/.test(path))
  if (matches?.length !== 1) return null

  const town = label(row.city, 36)
  const category = label(row.category?.name, 40)
  const brand = label(row.brand, 30)
  const model = label(row.model || row.title, 60)
  if (!town || /[\d/.]/.test(town) || !category || !brand || !model) return null
  const name = (model.toLowerCase().startsWith(brand.toLowerCase()) ? model : brand + ' ' + model)
    .replace(/\s+\d+ series (?=[a-z]+\d)/i, ' ')
  const price = '£' + (row.price_pence / 100).toFixed(row.price_pence % 100 ? 2 : 0)
  return { path: matches[0].storage_path, town, category, name, price,
    used: ['like_new', 'used', 'good', 'fair', 'very_good'].includes(row.condition) }
}
