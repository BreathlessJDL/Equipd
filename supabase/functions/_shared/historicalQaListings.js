// The historical carousel used 20 consecutive UUIDs per table (hex 01–14).
// Keep the seed script, account details and test credentials out of public bundles.
export function isHistoricalQaListingId(id) {
  if (String(id).toLowerCase() === 'd73e64f8-3e21-48e3-b22c-5be9ee3c61e4') return true // July 2026 Stripe live test
  return /^f4f4f4f4-0006-4006-8006-0000000000(?:0[1-9a-f]|1[0-4])$/i.test(id)
}

export function isQaCarouselReviewId(id) {
  return /^f4f4f4f4-0005-4005-8005-0000000000(?:0[1-9a-f]|1[0-4])$/i.test(id)
}

// URL-only submissions have no ID. Never match arbitrary titles or slug prefixes.
const historicalSlugs = new Set([
  'stripe-live-test-054620b0',
  'qa-carousel-seed-01-technogym-skillmill',
  'qa-carousel-seed-02-hammer-strength-iso-lateral-chest-press',
  'qa-carousel-seed-03-concept2-skierg',
  'qa-carousel-seed-04-rogue-echo-bike',
  'qa-carousel-seed-05-assaultrunner-pro',
  'qa-carousel-seed-06-nautilus-nitro-leg-press',
  'qa-carousel-seed-07-eleiko-competition-bar',
  'qa-carousel-seed-08-watson-dumbbell-rack',
  'qa-carousel-seed-09-life-fitness-integrity-treadmill',
  'qa-carousel-seed-10-precor-amt',
  'qa-carousel-seed-11-matrix-magnum-leg-press',
  'qa-carousel-seed-12-cybex-eagle-chest-press',
  'qa-carousel-seed-13-wattbike-atomx',
  'qa-carousel-seed-14-stairmaster-gauntlet',
  'qa-carousel-seed-15-life-fitness-ic7-bike',
  'qa-carousel-seed-16-technogym-skillrow',
  'qa-carousel-seed-17-rogue-monster-lite-rack',
  'qa-carousel-seed-18-jordan-urethane-dumbbell-set',
  'qa-carousel-seed-19-matrix-connexus-rig',
  'qa-carousel-seed-20-concept2-bikeerg',
])

export function isHistoricalQaListingSlug(slug) {
  return historicalSlugs.has(slug)
}
