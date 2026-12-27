// Collapse private routes before constructing GA4 URLs. Never forward free text.
const PRIVATE_ROUTE = /^\/(admin|auth|orders|messages|profile|settings|notifications|hub|login|forgot-password|signup|support|saved-listings|my-listings|edit-listing|shop)(?:\/|$)/i

export function sanitizeAnalyticsPagePath(path) {
  if (!path || typeof path !== 'string') return '/'
  const [pathname, query] = path.split('#')[0].split('?')
  if (!/^\/[a-z0-9_/-]*$/i.test(pathname) || pathname.includes('//')) return '/other'
  const privateRoute = pathname.match(PRIVATE_ROUTE)
  if (privateRoute) return '/' + privateRoute[1].toLowerCase()
  if (/^\/listings\/[^/]+\/edit/i.test(pathname)) return '/listings/edit'

  const safe = new URLSearchParams()
  for (const [key, value] of new URLSearchParams(query)) {
    if (key === 'radius' && /^\d{1,3}$/.test(value)) safe.set(key, value)
    if (/^utm_(source|medium|campaign)$/.test(key) && /^[a-z0-9_-]{1,64}$/i.test(value)) {
      safe.set(key, value)
    }
  }
  return safe.size ? pathname + '?' + safe.toString() : pathname
}

export function analyticsPageContext(pagePath) {
  const path = sanitizeAnalyticsPagePath(
    pagePath || window.location.pathname + window.location.search,
  )
  let referrer = ''
  try {
    if (document.referrer) referrer = new URL(document.referrer).origin
  } catch {
    // Omit malformed referrers.
  }
  return {
    page_path: path,
    page_location: window.location.origin + path,
    page_referrer: referrer,
    page_title: PRIVATE_ROUTE.test(path) || path !== window.location.pathname ? 'Equipd' : document.title,
  }
}
