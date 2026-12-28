/**
 * Buy used gym equipment landing page — content, SEO, and structured data.
 * Node-safe (no DOM). Shared by the React page and build-time prerender.
 */

import { mapLandingListingsForSeo, renderLandingListingsHtml } from './landingListingSeo.js'
import { EQUIPD_SITE_ORIGIN, getBrandLogoMeta, getBrandPagePath } from './brandCatalogueCore.js'
import { buildBreadcrumbSchema } from './breadcrumbStructuredData.js'
import {
  buildFaqPageSchemaNode,
  normalizeFaqItems,
  renderFaqPageScriptTag,
} from './faqPageStructuredData.js'
import { isActivePublicListingCandidate } from './listingDiscoveryEligibility.js'
import { EQUIPD_ORGANIZATION_ID, SITE_SCHEMA_ATTR } from './siteStructuredData.js'
import {
  BROWSE_PATH,
  BRANDS_PATH,
  BUYER_PROTECTION_PATH,
  CREATE_LISTING_PATH,
  SELL_GYM_EQUIPMENT_PATH,
  VALUATION_PATH,
  WEBPAGE_SCHEMA_KEY,
} from './sellGymEquipmentPage.js'

export const BUY_USED_GYM_EQUIPMENT_PATH = '/buy-used-gym-equipment'
export const HOW_BUYING_WORKS_PATH = '/help/how-buying-works'
export const COLLECTION_ORDERS_PATH = '/help/collection-orders'

export {
  BROWSE_PATH,
  BRANDS_PATH,
  BUYER_PROTECTION_PATH,
  CREATE_LISTING_PATH,
  SELL_GYM_EQUIPMENT_PATH,
  VALUATION_PATH,
  WEBPAGE_SCHEMA_KEY,
}

export const BUY_USED_GYM_EQUIPMENT_META_TITLE =
  'Used Gym Equipment for Sale UK | Buy Second Hand'

export const BUY_USED_GYM_EQUIPMENT_PAGE_TITLE =
  `${BUY_USED_GYM_EQUIPMENT_META_TITLE} | Equipd`

/** Unique buyer-intent snippet — no unsupported inventory quantities. */
export const BUY_USED_GYM_EQUIPMENT_META_DESCRIPTION =
  'Shop second-hand gym equipment across the UK. Compare used treadmills, weights, benches and commercial gym machines from independent sellers on Equipd.'

export const BUY_USED_GYM_EQUIPMENT_H1 = 'Used Gym Equipment for Sale'

/** WebPage JSON-LD headline matches the visible H1. */
const BUY_USED_GYM_EQUIPMENT_WEBPAGE_SCHEMA_HEADLINE = BUY_USED_GYM_EQUIPMENT_H1

export const BUY_USED_GYM_EQUIPMENT_EYEBROW = 'Find your next machine'

export const BUY_USED_GYM_EQUIPMENT_LEAD =
  'Browse used gym equipment for your home or gym across the UK. Compare asking prices, check collection or delivery with the seller and make an offer on Equipd.'

export const BUY_HERO_PRIMARY_CTA = Object.freeze({
  to: BROWSE_PATH,
  label: 'Browse Equipment',
})

export const BUY_HERO_SECONDARY_CTA_LABEL = 'Request Equipment'

export const BUY_HERO_TRUST_ITEMS = Object.freeze([
  'Buyer Protection',
  'Secure payments',
  'Sellers across the UK',
])

/** Bound the candidate pool to one public Browse query. */
export const BUY_LISTINGS_LIMIT = 12
export const BUY_CANDIDATE_LIMIT = BUY_LISTINGS_LIMIT * 4
export const BUY_LISTINGS_NOTE = 'Live marketplace'
export const BUY_LISTINGS_HEADING = 'Featured second-hand equipment'
export const BUY_LISTINGS_LEAD =
  'Browse equipment currently listed by sellers on Equipd.'
export const BUY_LISTINGS_CTA = 'View all equipment'
export const BUY_LISTINGS_EMPTY =
  'No live listings are available right now. Browse all equipment or request what you need — new stock appears as sellers list it.'
export const BUY_LISTINGS_LOADING_LABEL = 'Loading listings…'

export const BUY_EQUIPMENT_TYPE_NOTE = 'Shop by type'
export const BUY_EQUIPMENT_TYPE_HEADING = 'Shop used gym equipment by type'
export const BUY_EQUIPMENT_TYPE_LEAD =
  'Compare home and commercial equipment by type, from folding treadmills to cable machines.'

export const BUY_SHORTCUTS = Object.freeze([
  { label: 'Treadmills', to: '/used-commercial-treadmills', icon: 'treadmill-menu-icon.png' },
  { label: 'Exercise bikes', to: '/used-commercial-exercise-bikes', icon: 'upright-bike-menu-icon.png' },
  { label: 'Dumbbells', to: '/used-commercial-dumbbells', icon: 'dumbbells-menu-icon.png' },
  { label: 'Benches', to: '/used-commercial-benches', icon: 'bench-menu-icon.svg' },
  { label: 'Strength machines', to: '/commercial-strength-equipment', icon: 'pin-loaded-menu-icon.png' },
  { label: 'Commercial equipment', to: '/commercial-gym-equipment', icon: 'multi-gym-menu-icon.png' },
])

/** Curated SEO landings only — every `to` must exist as an indexed route. */
export const BUY_EQUIPMENT_TYPES = Object.freeze([
  {
    id: 'treadmills',
    label: 'Commercial Treadmills',
    description: 'Facility-grade running decks',
    to: '/used-commercial-treadmills',
  },
  {
    id: 'bikes',
    label: 'Commercial Exercise Bikes',
    description: 'Upright, recumbent and studio bikes',
    to: '/used-commercial-exercise-bikes',
  },
  {
    id: 'cross-trainers',
    label: 'Commercial Cross Trainers',
    description: 'Ellipticals built for high use',
    to: '/used-commercial-cross-trainers',
  },
  {
    id: 'rowers',
    label: 'Commercial Rowing Machines',
    description: 'Air and magnetic rowers',
    to: '/used-commercial-rowing-machines',
  },
  {
    id: 'functional',
    label: 'Functional Trainers',
    description: 'Cable stations and frames',
    to: '/used-functional-trainers',
  },
  {
    id: 'cables',
    label: 'Cable Machines',
    description: 'Dual cable and multi-stations',
    to: '/used-cable-machines',
  },
  {
    id: 'plate',
    label: 'Plate-Loaded Machines',
    description: 'Plate-loaded strength stations',
    to: '/used-plate-loaded-machines',
  },
  {
    id: 'pin',
    label: 'Pin-Loaded Machines',
    description: 'Stack machines for clubs and homes',
    to: '/used-pin-loaded-machines',
  },
  {
    id: 'home-treadmills',
    label: 'Home Treadmills',
    description: 'Home running machines',
    to: '/home-treadmills',
  },
  {
    id: 'home-rowers',
    label: 'Home Rowing Machines',
    description: 'Home gym rowers',
    to: '/home-rowing-machines',
  },
])

export const BUY_BRAND_NOTE = 'Shop by brand'
export const BUY_BRAND_HEADING = 'Shop used gym equipment by brand'
export const BUY_BRAND_LEAD =
  'Browse used equipment from manufacturers buyers search for most often on Equipd.'

export const BUY_FEATURED_BRAND_SLUGS = Object.freeze([
  'life-fitness',
  'concept2',
  'wattbike',
  'cybex',
  'hammer-strength',
  'technogym',
  'matrix-fitness',
  'precor',
])

export const BUY_CONTEXT_NOTE = 'Commercial or home'
export const BUY_CONTEXT_HEADING = 'Shop commercial or home gym equipment'
export const BUY_CONTEXT_LEAD =
  'Start with the right buyer context, then refine by cardio, strength, type or brand.'

export const BUY_LOCATION_NOTE = 'Shop by location'
export const BUY_LOCATION_HEADING = 'Used gym equipment near you'
export const BUY_LOCATION_LEAD =
  'Browse live listings in major UK cities, then collect locally or arrange delivery with the seller.'

export const BUY_LOCATION_HUBS = Object.freeze([
  { id: 'birmingham', label: 'Birmingham', description: 'West Midlands listings', to: '/listings/birmingham' },
  { id: 'leeds', label: 'Leeds', description: 'West Yorkshire listings', to: '/listings/leeds' },
  { id: 'manchester', label: 'Manchester', description: 'Greater Manchester listings', to: '/listings/manchester' },
  { id: 'london', label: 'London', description: 'London and nearby towns', to: '/listings/london' },
  { id: 'glasgow', label: 'Glasgow', description: 'Glasgow and nearby towns', to: '/listings/glasgow' },
  { id: 'sheffield', label: 'Sheffield', description: 'South Yorkshire listings', to: '/listings/sheffield' },
  { id: 'bristol', label: 'Bristol', description: 'Bristol and nearby towns', to: '/listings/bristol' },
  { id: 'liverpool', label: 'Liverpool', description: 'Merseyside listings', to: '/listings/liverpool' },
  { id: 'newcastle', label: 'Newcastle', description: 'Tyneside listings', to: '/listings/newcastle' },
  { id: 'cardiff', label: 'Cardiff', description: 'Cardiff and nearby towns', to: '/listings/cardiff' },
])

export const BUY_CONTEXT_HUBS = Object.freeze([
  {
    id: 'commercial',
    label: 'Commercial Gym Equipment',
    description: 'Facility-grade cardio and strength from UK sellers',
    to: '/commercial-gym-equipment',
    children: Object.freeze([
      { label: 'Commercial cardio', to: '/commercial-cardio-equipment' },
      { label: 'Commercial strength', to: '/commercial-strength-equipment' },
    ]),
  },
  {
    id: 'home',
    label: 'Home Gym Equipment',
    description: 'Home cardio, strength and multi-gym kit',
    to: '/home-gym-equipment',
    children: Object.freeze([
      { label: 'Home cardio', to: '/home-cardio-equipment' },
      { label: 'Home strength', to: '/home-strength-equipment' },
    ]),
  },
])

export const BUY_WANTED_NOTE = 'Need something specific?'
export const BUY_WANTED_HEADING = "Can't find what you're looking for?"
export const BUY_WANTED_LEAD =
  'Tell Equipd what equipment you want. We will notify you when a matching listing appears.'
export const BUY_WANTED_CTA_LABEL = 'Request Equipment'

export const BUY_HERO_ANNOTATIONS = Object.freeze([
  'Find the right equipment',
  'Chat with sellers and agree a price',
  'Secure payment through Equipd',
  "Protected until you're happy",
])

const JOURNEY_IMAGE_DIR = '/images/buy'
const HERO_IMAGE_DIR = '/buy-used-gym-equipment'

export const BUY_USED_GYM_EQUIPMENT_OG_IMAGE = Object.freeze({
  src: `${HERO_IMAGE_DIR}/buy-used-gym-equipment-og.png`,
  width: 1200,
  height: 630,
  alt: 'Equipd marketplace preview for buying used gym equipment in the UK',
})

/** Right-hand hero artwork — buyer journey collage. */
export const BUY_HERO_ARTWORK = Object.freeze({
  src: `${HERO_IMAGE_DIR}/buy-used-gym-equipment-marketplace.webp`,
  srcPng: `${HERO_IMAGE_DIR}/buy-used-gym-equipment-marketplace.png`,
  width: 1535,
  height: 1024,
  alt: 'Equipd listing, seller chat and Buyer Protection cards for buying used gym equipment',
})

/**
 * Mobile sizes helper retained for documentation / future responsive srcsets.
 * Desktop journey sources now use the full 1536w asset only (no density pick).
 */
export const BUY_JOURNEY_IMAGE_SIZES =
  '(max-width: 767px) 92vw, (max-width: 1199px) 42vw, 22vw'

function buildJourneyImageSet(baseName, { width = 1536, height = 1024 } = {}) {
  return {
    imageSrc: `${JOURNEY_IMAGE_DIR}/${baseName}.webp`,
    imageSrcPng: `${JOURNEY_IMAGE_DIR}/${baseName}.png`,
    imageSrcMobile: `${JOURNEY_IMAGE_DIR}/${baseName}-800.webp`,
    imageSrcMobilePng: `${JOURNEY_IMAGE_DIR}/${baseName}-800.png`,
    imageWidth: width,
    imageHeight: height,
  }
}

export const BUY_JOURNEY_HEADING = 'How buying on Equipd works'
export const BUY_JOURNEY_LEAD =
  'Find second-hand gym equipment, agree a price, pay securely and collect with Buyer Protection.'

export const BUY_JOURNEY_STEPS = Object.freeze([
  {
    step: 1,
    title: 'Find your equipment',
    description:
      'Search or browse used gym equipment for sale across the UK. Filter by brand, category, location and price to find commercial machines or home gym kit.',
    ...buildJourneyImageSet('step-1'),
    imageAlt:
      'Equipd browse screen showing used gym equipment listings with search and filters',
  },
  {
    step: 2,
    title: 'Agree a price',
    description:
      'Message the seller, ask about condition and make an offer. Agree a price that works for both of you before you pay.',
    ...buildJourneyImageSet('buy-journey-step-2'),
    imageAlt: 'Equipd messaging screen with a buyer offer on a used gym machine',
  },
  {
    step: 3,
    title: 'Secure your purchase',
    description:
      'Pay securely through Equipd with Stripe. Your payment is held safely until you confirm handover, and checkout shows the Buyer Protection fee clearly.',
    ...buildJourneyImageSet('buy-journey-step-3'),
    imageAlt:
      'Equipd secure checkout with item price, Buyer Protection fee and pay securely button',
  },
  {
    step: 4,
    title: 'Collect with confidence',
    description:
      'Collect in person, arrange seller delivery or use a buyer courier. Once you confirm handover, the seller gets paid and your 24-hour Buyer Protection period begins.',
    ...buildJourneyImageSet('buy-journey-step-4'),
    imageAlt:
      'Buyer confirming gym equipment handover on Equipd with QR code and Buyer Protection',
  },
])

export const BUY_VALUATION_EYEBROW = "Not sure what it's worth?"
export const BUY_VALUATION_HEADING = 'Check the value first'
export const BUY_VALUATION_COPY =
  'Get a free market estimate before you buy used gym equipment. Equipd’s valuation tool helps you understand what similar machines may be worth so you can buy with more confidence.'

export const BUY_VALUATION_STEPS = Object.freeze([
  {
    label: 'Search',
    body: 'Find your equipment',
  },
  {
    label: 'Details',
    body: 'Answer a few quick questions',
  },
  {
    label: 'Estimate',
    body: 'See the estimated market value',
  },
  {
    label: 'Buy with confidence',
    body: 'Make a more informed purchase',
    emphasize: true,
  },
])

export const BUY_BENEFITS_HEADING = 'Why buy on Equipd?'

export const BUY_BENEFITS = Object.freeze([
  {
    id: 'buyer-protection',
    title: 'Buyer Protection',
    body: 'Eligible purchases are protected through Equipd after handover, giving you time to raise an issue if something is not right.',
  },
  {
    id: 'secure-payments',
    title: 'Secure payments',
    body: 'Payments are processed securely through Stripe. Funds are managed through Equipd rather than paid directly to the seller.',
  },
  {
    id: 'specialist-marketplace',
    title: 'Specialist marketplace',
    body: 'Equipd is built specifically for commercial and home gym equipment, without the clutter of a general classifieds marketplace.',
  },
])

export const BUY_MID_CTA_HEADING = 'Ready to buy used gym equipment?'
export const BUY_MID_CTA_LEAD =
  'Browse used commercial and home gym equipment listed by independent sellers across the UK.'
export const BUY_MID_CTA_LABEL = 'Browse Equipment Now'

export const BUY_GUIDE_NOTE = 'A practical guide'
export const BUY_GUIDE_HEADING = 'Buying used gym equipment in the UK'
export const BUY_GUIDE_INTRO =
  'If you want to buy used gym equipment in the UK, a specialist marketplace makes the process clearer. Equipd connects buyers with independent sellers of commercial and home gym machines, with on-platform messaging, secure Stripe payments and Buyer Protection on eligible purchases.'

export const BUY_GUIDE_HIGHLIGHTS = Object.freeze([
  'Used commercial and home gym equipment',
  'Secure Stripe payments',
  'Buyer Protection after confirmed handover',
])

export const BUY_GUIDE_PARAGRAPHS = Object.freeze([
  {
    id: 'value',
    text: 'Buying second-hand gym equipment can offer better value than buying new, especially for treadmills, bikes, racks and commercial gym machines that still have years of use left. Age, condition, service history and how easy collection is all affect a fair price.',
  },
  {
    id: 'commercial-home',
    text: 'Commercial gym equipment for sale is often built for heavy facility use, while home gym equipment for sale can be simpler to move and install. Either way, check the brand, model and manufacture year, and ask for clear photos before you offer.',
  },
  {
    id: 'checks',
    text: 'Before you buy used gym machines, ask about wear, missing parts and any service history. For large items, measure doorways, lifts and access routes so collection day is straightforward. Keep the conversation in Equipd messages so it stays with the listing.',
  },
  {
    id: 'fulfilment',
    text: 'Fulfilment can be buyer collection, seller delivery or a buyer-arranged courier. Collection and seller delivery use Equipd’s QR confirmation after you inspect the equipment. Courier sales use collection evidence and delivery confirmation instead. Equipd does not run a nationwide delivery fleet.',
  },
  {
    id: 'marketplace',
    text: 'Equipd is the marketplace, not the seller. Listings are offered by independent sellers across the UK. You pay through Equipd so funds are held until handover is confirmed, then eligible purchases have a 24-hour Buyer Protection period.',
  },
])

export const BUY_GUIDE_LINKS = Object.freeze([
  {
    before: 'Looking for facility-grade kit? Explore ',
    link: { to: '/commercial-gym-equipment', label: 'commercial gym equipment' },
    after: '.',
  },
  {
    before: 'Building a home setup? Browse ',
    link: { to: '/home-gym-equipment', label: 'home gym equipment' },
    after: '.',
  },
  {
    before: 'Browse live ',
    link: { to: BROWSE_PATH, label: 'used gym equipment listings' },
    after: '.',
  },
  {
    before: 'See current ',
    link: { to: '/commercial-gym-equipment', label: 'commercial gym equipment for sale' },
    after: '.',
  },
  {
    before: 'Shop ',
    link: { to: '/used-commercial-treadmills', label: 'used commercial treadmills' },
    after: ' and other equipment types.',
  },
  {
    before: 'Compare models in ',
    link: { to: BRANDS_PATH, label: 'Equipment Values' },
    after: '.',
  },
  {
    before: 'Check a price with the ',
    link: { to: VALUATION_PATH, label: 'free valuation tool' },
    after: '.',
  },
  {
    before: 'Selling instead? Read how to ',
    link: { to: SELL_GYM_EQUIPMENT_PATH, label: 'sell gym equipment' },
    after: ' on Equipd.',
  },
])

export const BUY_GUIDE_BRAND_LINKS = Object.freeze(
  BUY_FEATURED_BRAND_SLUGS.map((slug) => {
    const meta = getBrandLogoMeta(slug)
    return {
      label: meta?.displayName || slug,
      to: getBrandPagePath(slug),
      slug,
    }
  }),
)

export const BUY_FAQ_NOTE = 'Common questions'
export const BUY_FAQ_INTRO =
  'Answers on Buyer Protection, offers, collection, delivery and how to buy used gym equipment safely on Equipd.'

export const BUY_FAQ_ITEMS = Object.freeze([
  {
    question: 'How does Buyer Protection work?',
    answer:
      'When you pay through Equipd, funds are held securely until handover is confirmed. After confirmed collection or delivery, eligible purchases have a 24-hour Buyer Protection period. If something is significantly wrong, you can raise a case with evidence during that window for Equipd to review.',
  },
  {
    question: 'Can I inspect the equipment before I buy?',
    answer:
      'For collection and seller delivery, you can inspect and test the equipment before confirming handover with Equipd’s QR code. Confirm only when you are satisfied. Courier orders follow a different evidence-based process because you are not present at collection.',
  },
  {
    question: 'Can I make an offer on a listing?',
    answer:
      'Yes. Message the seller on Equipd to ask questions, then make an offer. The seller can accept, decline or reply with a counter offer.',
  },
  {
    question: 'What collection and delivery options are available?',
    answer:
      'Sellers can offer buyer collection, seller delivery or a buyer-arranged courier. Collection and seller delivery use QR confirmation. Courier sales use collection evidence and delivery confirmation. Equipd does not operate a nationwide delivery fleet.',
  },
  {
    question: 'Can I arrange my own courier?',
    answer:
      'Yes, when the listing allows a buyer-arranged courier. You organise collection and delivery. The seller provides handover evidence when the courier collects, and you confirm delivery once the equipment arrives.',
  },
  {
    question: 'How do I buy used commercial gym equipment safely?',
    answer:
      'Use Equipd messaging to confirm condition and access, then pay through Equipd checkout rather than cash or bank transfer. Inspect commercial machines carefully before QR confirmation on collection or seller delivery, and raise any eligible issue during the 24-hour Buyer Protection period if something is wrong after handover.',
  },
  {
    question: 'When does the seller receive payment?',
    answer:
      'Payment is held by Equipd until handover is confirmed. After confirmation, the 24-hour Buyer Protection period runs. If no eligible issue is raised, the order moves toward completion and the seller payout is released through Stripe.',
  },
  {
    question: 'What should I check before buying used gym equipment?',
    answer:
      'Confirm the brand, model, age and condition. Ask for extra photos or service history if needed, and check access for large machines. Use Equipd messaging so the conversation stays with the listing.',
  },
  {
    question: 'Can I use the valuation tool before buying?',
    answer:
      'Yes. The free valuation tool gives an estimated market value based on similar equipment. It is guidance only, not a guaranteed purchase price or sale price.',
  },
  {
    question: 'Is Equipd the seller of the equipment?',
    answer:
      'No. Equipd is a marketplace. Listings are offered by independent sellers. Equipd provides messaging, secure checkout, handover confirmation and Buyer Protection for eligible purchases.',
  },
  {
    question: 'What happens if there is a problem after handover?',
    answer:
      'Raise a case from your order during the 24-hour Buyer Protection period and provide supporting evidence. Equipd reviews eligible issues case by case. Buyer Protection is not an automatic return policy for a change of mind.',
  },
])

export function buildBuyUsedGymEquipmentOpenGraph() {
  const pageUrl = `${EQUIPD_SITE_ORIGIN}${BUY_USED_GYM_EQUIPMENT_PATH}`
  const imageUrl = `${EQUIPD_SITE_ORIGIN}${BUY_USED_GYM_EQUIPMENT_OG_IMAGE.src}`
  return {
    'og:type': 'website',
    'og:site_name': 'Equipd',
    'og:locale': 'en_GB',
    'og:url': pageUrl,
    'og:title': BUY_USED_GYM_EQUIPMENT_PAGE_TITLE,
    'og:description': BUY_USED_GYM_EQUIPMENT_META_DESCRIPTION,
    'og:image': imageUrl,
    'og:image:width': String(BUY_USED_GYM_EQUIPMENT_OG_IMAGE.width),
    'og:image:height': String(BUY_USED_GYM_EQUIPMENT_OG_IMAGE.height),
    'og:image:alt': BUY_USED_GYM_EQUIPMENT_OG_IMAGE.alt,
    'twitter:card': 'summary_large_image',
    'twitter:title': BUY_USED_GYM_EQUIPMENT_PAGE_TITLE,
    'twitter:description': BUY_USED_GYM_EQUIPMENT_META_DESCRIPTION,
    'twitter:image': imageUrl,
  }
}

export function buildBuyUsedGymEquipmentBreadcrumbSchema() {
  return buildBreadcrumbSchema(
    [
      { name: 'Home', item: '/' },
      { name: 'Buy Used Gym Equipment', item: BUY_USED_GYM_EQUIPMENT_PATH },
    ],
    { canonicalUrl: BUY_USED_GYM_EQUIPMENT_PATH },
  )
}

export function buildBuyUsedGymEquipmentWebPageSchema() {
  const pageUrl = `${EQUIPD_SITE_ORIGIN}${BUY_USED_GYM_EQUIPMENT_PATH}`
  const imageUrl = `${EQUIPD_SITE_ORIGIN}${BUY_USED_GYM_EQUIPMENT_OG_IMAGE.src}`
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${pageUrl}#webpage`,
    url: pageUrl,
    name: BUY_USED_GYM_EQUIPMENT_PAGE_TITLE,
    headline: BUY_USED_GYM_EQUIPMENT_WEBPAGE_SCHEMA_HEADLINE,
    description: BUY_USED_GYM_EQUIPMENT_META_DESCRIPTION,
    inLanguage: 'en-GB',
    isPartOf: {
      '@id': `${EQUIPD_SITE_ORIGIN}/#website`,
    },
    about: {
      '@type': 'Thing',
      name: 'Buy used gym equipment',
    },
    significantLink: [
      `${EQUIPD_SITE_ORIGIN}${BROWSE_PATH}`,
      `${EQUIPD_SITE_ORIGIN}/commercial-gym-equipment`,
      `${EQUIPD_SITE_ORIGIN}/home-gym-equipment`,
      ...BUY_LOCATION_HUBS.map((hub) => `${EQUIPD_SITE_ORIGIN}${hub.to}`),
      `${EQUIPD_SITE_ORIGIN}/commercial-cardio-equipment`,
      `${EQUIPD_SITE_ORIGIN}/commercial-strength-equipment`,
      `${EQUIPD_SITE_ORIGIN}${BRANDS_PATH}`,
      `${EQUIPD_SITE_ORIGIN}${VALUATION_PATH}`,
      `${EQUIPD_SITE_ORIGIN}${SELL_GYM_EQUIPMENT_PATH}`,
      ...BUY_EQUIPMENT_TYPES.slice(0, 6).map(
        (category) => `${EQUIPD_SITE_ORIGIN}${category.to}`,
      ),
      ...BUY_FEATURED_BRAND_SLUGS.slice(0, 5).map(
        (slug) => `${EQUIPD_SITE_ORIGIN}${getBrandPagePath(slug)}`,
      ),
    ],
    primaryImageOfPage: {
      '@type': 'ImageObject',
      url: imageUrl,
      width: BUY_USED_GYM_EQUIPMENT_OG_IMAGE.width,
      height: BUY_USED_GYM_EQUIPMENT_OG_IMAGE.height,
    },
    image: [imageUrl],
    publisher: {
      '@id': EQUIPD_ORGANIZATION_ID,
    },
  }
}

export const BUY_LOCAL_SHORTCUTS = BUY_LOCATION_HUBS.filter(({ id }) =>
  ['glasgow', 'leeds', 'birmingham'].includes(id))

function publishedTime(row) {
  return Date.parse(row.created_at || row.published_at) || 0
}

function featureScore(row) {
  const photo = row.primary_image_url || row.listing_images?.[0]?.url
  const complete = photo && row.price_pence > 0
  if (!complete) return 0
  // December buyer demand highlighted treadmills, power racks and commercial kit.
  const category = row.category?.slug || row.category_slug
  return 1 + Number(category === 'treadmill' || category === 'squat-rack' || row.rating === 'full_commercial')
}

export function selectBuyHubListings(listings = [], { limit = BUY_LISTINGS_LIMIT } = {}) {
  const candidates = (Array.isArray(listings) ? listings : [])
    .filter(isActivePublicListingCandidate)
    .sort((a, b) => publishedTime(b) - publishedTime(a) || a.slug.localeCompare(b.slug))
    .slice(0, BUY_CANDIDATE_LIMIT)
  const fortnight = 14 * 24 * 60 * 60 * 1000
  const now = Date.now()
  const ageBand = (row) => Math.floor((now - publishedTime(row)) / fortnight)
  candidates.sort((a, b) => ageBand(a) - ageBand(b) || featureScore(b) - featureScore(a))
  const categories = new Set()
  const brands = new Set()
  const selected = new Map()
  for (const pass of ['distinct', 'category', 'brand', 'fill']) {
    for (const row of candidates) {
      if (selected.size >= limit) break
      if (selected.has(row.slug)) continue
      const category = row.category?.slug || row.category_slug || row.category?.name?.toLowerCase()
      const brand = row.brand?.trim().toLowerCase()
      const newCategory = category && category !== 'other' && !categories.has(category)
      const newBrand = brand && brand !== 'other' && !brands.has(brand)
      if (pass === 'distinct' && !(newCategory && newBrand)) continue
      if (pass === 'category' && !newCategory) continue
      if (pass === 'brand' && !newBrand) continue
      selected.set(row.slug, row)
      categories.add(category)
      brands.add(brand)
    }
  }
  return [...selected.values()]
}

/**
 * Prerender-safe listing summaries (title + /listings/{slug}).
 * @param {Array<object>} listings
 * @param {{ limit?: number }} [options]
 */
export function mapBuyHubListingsForSeo(listings = [], { limit = BUY_LISTINGS_LIMIT } = {}) {
  return mapLandingListingsForSeo(selectBuyHubListings(listings, { limit }), { limit })
}

export function buildBuyUsedGymEquipmentCollectionSchema(listings = []) {
  const pageUrl = `${EQUIPD_SITE_ORIGIN}${BUY_USED_GYM_EQUIPMENT_PATH}`
  const listingSummaries = mapBuyHubListingsForSeo(listings)
  const itemListElement = listingSummaries.length
    ? listingSummaries.map((listing, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: listing.title,
        url: `${EQUIPD_SITE_ORIGIN}${listing.href}`,
      }))
    : BUY_EQUIPMENT_TYPES.map((category, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: category.label,
        url: `${EQUIPD_SITE_ORIGIN}${category.to}`,
      }))

  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${pageUrl}#collection`,
    url: pageUrl,
    name: BUY_USED_GYM_EQUIPMENT_H1,
    description: BUY_USED_GYM_EQUIPMENT_META_DESCRIPTION,
    isPartOf: { '@id': `${pageUrl}#webpage` },
    about: {
      '@type': 'Thing',
      name: 'Used gym equipment for sale',
    },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement,
    },
  }
}

export function buildBuyUsedGymEquipmentFaqSchema() {
  return buildFaqPageSchemaNode([...BUY_FAQ_ITEMS], {
    canonicalUrl: BUY_USED_GYM_EQUIPMENT_PATH,
  })
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderFaqSectionHtml(faqs = []) {
  const { items } = normalizeFaqItems(faqs)
  if (!items.length) return ''

  return items
    .map(
      (entry) => `<details>
      <summary>${escapeHtml(entry.question)}</summary>
      <p>${escapeHtml(entry.answer)}</p>
    </details>`,
    )
    .join('\n    ')
}

function renderGuideSectionHtml() {
  const highlights = BUY_GUIDE_HIGHLIGHTS.map((item) => `<li>${escapeHtml(item)}</li>`).join('')
  const paragraphs = BUY_GUIDE_PARAGRAPHS.map(
    (entry) => `<p>${escapeHtml(entry.text)}</p>`,
  ).join('\n    ')
  const links = BUY_GUIDE_LINKS.map(
    (item) =>
      `<li>${escapeHtml(item.before)}<a href="${escapeHtml(item.link.to)}">${escapeHtml(item.link.label)}</a>${escapeHtml(item.after)}</li>`,
  ).join('')
  const brands = BUY_GUIDE_BRAND_LINKS.map(
    (brand) => `<a href="${escapeHtml(brand.to)}">${escapeHtml(brand.label)}</a>`,
  ).join(' · ')

  return `<section aria-labelledby="seo-buy-guide-heading">
    <p>${escapeHtml(BUY_GUIDE_NOTE)}</p>
    <h2 id="seo-buy-guide-heading">${escapeHtml(BUY_GUIDE_HEADING)}</h2>
    <p>${escapeHtml(BUY_GUIDE_INTRO)}</p>
    <ul>${highlights}</ul>
    ${paragraphs}
    <ul>${links}</ul>
    <p>Popular brands: ${brands}</p>
  </section>`
}

/**
 * Build SEO document for build-time prerender (/buy-used-gym-equipment/index.html).
 * @param {{ listings?: Array<object> }} [options]
 */
export function buildBuyUsedGymEquipmentSeoDocument({ listings = [] } = {}) {
  const listingHtml = renderLandingListingsHtml({
    listings: selectBuyHubListings(listings),
    emptyMessage: BUY_LISTINGS_EMPTY,
  })

  const equipmentTypeItems = BUY_EQUIPMENT_TYPES.map(
    (category) =>
      `<li><a href="${escapeHtml(category.to)}">${escapeHtml(category.label)}</a> — ${escapeHtml(category.description)}</li>`,
  ).join('')

  const brandItems = BUY_FEATURED_BRAND_SLUGS.map((slug) => {
    const meta = getBrandLogoMeta(slug)
    const name = meta?.displayName || slug
    return `<li><a href="${escapeHtml(getBrandPagePath(slug))}">${escapeHtml(name)}</a></li>`
  }).join('')

  const locationItems = BUY_LOCATION_HUBS.map(
    (hub) =>
      `<li><a href="${escapeHtml(hub.to)}">${escapeHtml(hub.label)}</a> — ${escapeHtml(hub.description)}</li>`,
  ).join('')

  const contextItems = BUY_CONTEXT_HUBS.map((hub) => {
    const children = (hub.children || [])
      .map((child) => `<a href="${escapeHtml(child.to)}">${escapeHtml(child.label)}</a>`)
      .join(' · ')
    return `<li>
      <a href="${escapeHtml(hub.to)}">${escapeHtml(hub.label)}</a> — ${escapeHtml(hub.description)}
      ${children ? `<p>${children}</p>` : ''}
    </li>`
  }).join('')

  const journeyItems = BUY_JOURNEY_STEPS.map(
    (step) => `<li>
      <h3>${escapeHtml(String(step.step))}. ${escapeHtml(step.title)}</h3>
      <picture>
        <source media="(max-width: 767px)" type="image/webp" srcset="${escapeHtml(step.imageSrcMobile)}" />
        <source media="(max-width: 767px)" type="image/png" srcset="${escapeHtml(step.imageSrcMobilePng)}" />
        <source media="(min-width: 768px)" type="image/png" srcset="${escapeHtml(step.imageSrcPng)}" />
        <source media="(min-width: 768px)" type="image/webp" srcset="${escapeHtml(step.imageSrc)}" />
        <img
          src="${escapeHtml(step.imageSrcPng)}"
          alt="${escapeHtml(step.imageAlt)}"
          width="${step.imageWidth}"
          height="${step.imageHeight}"
          loading="lazy"
          decoding="async"
        />
      </picture>
      <p>${escapeHtml(step.description)}</p>
    </li>`,
  ).join('\n      ')

  const benefitItems = BUY_BENEFITS.map(
    (item) => `<li><strong>${escapeHtml(item.title)}</strong> ${escapeHtml(item.body)}</li>`,
  ).join('\n      ')

  const valuationSteps = BUY_VALUATION_STEPS.map(
    (step) => `<li><strong>${escapeHtml(step.label)}</strong> ${escapeHtml(step.body)}</li>`,
  ).join('')

  const bodyHtml = `
<article class="seo-prerender buy-used-gym-equipment-seo">
  <nav aria-label="Breadcrumb"><p><a href="/">Home</a> <span aria-hidden="true">/</span> Buy Used Gym Equipment</p></nav>
  <header>
    <p>${escapeHtml(BUY_USED_GYM_EQUIPMENT_EYEBROW)}</p>
    <h1>${escapeHtml(BUY_USED_GYM_EQUIPMENT_H1)}</h1>
    <p>${escapeHtml(BUY_USED_GYM_EQUIPMENT_LEAD)}</p>
    <p><a href="${BUY_HERO_PRIMARY_CTA.to}">${escapeHtml(BUY_HERO_PRIMARY_CTA.label)}</a></p>
    <ul>${BUY_HERO_TRUST_ITEMS.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
  </header>
  <nav aria-label="Shop by category">
    ${BUY_SHORTCUTS.map(({ to, label }) => `<a href="${to}">${escapeHtml(label)}</a>`).join(' · ')}
    <a href="#buy-locations-heading">Shop near you</a>
    ${BUY_LOCAL_SHORTCUTS.map(({ to, label }) => `<a href="${to}">${escapeHtml(label)}</a>`).join(' · ')}
  </nav>
  <section aria-labelledby="seo-buy-listings-heading">
    <p>${escapeHtml(BUY_LISTINGS_NOTE)}</p>
    <h2 id="seo-buy-listings-heading">${escapeHtml(BUY_LISTINGS_HEADING)}</h2>
    <p>${escapeHtml(BUY_LISTINGS_LEAD)}</p>
    ${listingHtml}
    <p><a href="${BROWSE_PATH}">${escapeHtml(BUY_LISTINGS_CTA)}</a></p>
  </section>
  <section aria-labelledby="seo-buy-journey-heading">
    <h2 id="seo-buy-journey-heading">${escapeHtml(BUY_JOURNEY_HEADING)}</h2>
    <p>${escapeHtml(BUY_JOURNEY_LEAD)}</p>
    <ol>${journeyItems}</ol>
  </section>
  <section aria-labelledby="seo-buy-types-heading">
    <p>${escapeHtml(BUY_EQUIPMENT_TYPE_NOTE)}</p>
    <h2 id="seo-buy-types-heading">${escapeHtml(BUY_EQUIPMENT_TYPE_HEADING)}</h2>
    <p>${escapeHtml(BUY_EQUIPMENT_TYPE_LEAD)}</p>
    <ul>${equipmentTypeItems}</ul>
  </section>
  <section aria-labelledby="seo-buy-brands-heading">
    <p>${escapeHtml(BUY_BRAND_NOTE)}</p>
    <h2 id="seo-buy-brands-heading">${escapeHtml(BUY_BRAND_HEADING)}</h2>
    <p>${escapeHtml(BUY_BRAND_LEAD)}</p>
    <ul>${brandItems}</ul>
  </section>
  <section aria-labelledby="buy-locations-heading">
    <p>${escapeHtml(BUY_LOCATION_NOTE)}</p>
    <h2 id="buy-locations-heading">${escapeHtml(BUY_LOCATION_HEADING)}</h2>
    <p>${escapeHtml(BUY_LOCATION_LEAD)}</p>
    <ul>${locationItems}</ul>
  </section>
  <section aria-labelledby="seo-buy-context-heading">
    <p>${escapeHtml(BUY_CONTEXT_NOTE)}</p>
    <h2 id="seo-buy-context-heading">${escapeHtml(BUY_CONTEXT_HEADING)}</h2>
    <p>${escapeHtml(BUY_CONTEXT_LEAD)}</p>
    <ul>${contextItems}</ul>
  </section>
  <section aria-labelledby="seo-buy-wanted-heading">
    <p>${escapeHtml(BUY_WANTED_NOTE)}</p>
    <h2 id="seo-buy-wanted-heading">${escapeHtml(BUY_WANTED_HEADING)}</h2>
    <p>${escapeHtml(BUY_WANTED_LEAD)}</p>
  </section>
  ${renderGuideSectionHtml()}
  <section aria-labelledby="seo-buy-benefits-heading">
    <h2 id="seo-buy-benefits-heading">${escapeHtml(BUY_BENEFITS_HEADING)}</h2>
    <ul>${benefitItems}</ul>
  </section>
  <section aria-labelledby="seo-buy-valuation-heading">
    <p>${escapeHtml(BUY_VALUATION_EYEBROW)}</p>
    <h2 id="seo-buy-valuation-heading">${escapeHtml(BUY_VALUATION_HEADING)}</h2>
    <p>${escapeHtml(BUY_VALUATION_COPY)}</p>
    <ol>${valuationSteps}</ol>
    <p><a href="${VALUATION_PATH}">Get a Free Valuation</a> · <a href="${BROWSE_PATH}">Browse Equipment</a></p>
  </section>
  <section aria-labelledby="seo-buy-faq-heading">
    <h2 id="seo-buy-faq-heading">Frequently asked questions</h2>
    <p>${escapeHtml(BUY_FAQ_NOTE)}</p>
    <p>${escapeHtml(BUY_FAQ_INTRO)}</p>
    ${renderFaqSectionHtml(BUY_FAQ_ITEMS)}
  </section>
</article>`.trim()

  return {
    path: BUY_USED_GYM_EQUIPMENT_PATH,
    title: BUY_USED_GYM_EQUIPMENT_PAGE_TITLE,
    description: BUY_USED_GYM_EQUIPMENT_META_DESCRIPTION,
    canonicalPath: BUY_USED_GYM_EQUIPMENT_PATH,
    robots: 'index, follow, max-image-preview:large',
    openGraph: buildBuyUsedGymEquipmentOpenGraph(),
    headLinks: [
      {
        rel: 'preload',
        as: 'image',
        href: BUY_HERO_ARTWORK.src,
        type: 'image/webp',
        media: '(min-width: 768px)',
        fetchPriority: 'high',
      },
    ],
    jsonLd: [
      buildBuyUsedGymEquipmentWebPageSchema(),
      buildBuyUsedGymEquipmentCollectionSchema(listings),
      buildBuyUsedGymEquipmentBreadcrumbSchema(),
      buildBuyUsedGymEquipmentFaqSchema(),
    ].filter(Boolean),
    bodyHtml,
  }
}

export { renderFaqPageScriptTag, SITE_SCHEMA_ATTR }
