import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import BrowseActiveFilterChips from '../components/browse/BrowseActiveFilterChips'
import ListingBrowseFilters from '../components/ListingBrowseFilters'
import ListingBrowseResults from '../components/ListingBrowseResults'
import HomeHeroCarousel from '../components/home/HomeHeroCarousel'
import HomeDiscoverySection from '../components/home/HomeDiscoverySection'
import HomeRecentListings from '../components/home/HomeRecentListings'
import HomepageWantedRequestFloatingTrigger from '../components/wanted/HomepageWantedRequestFloatingTrigger'
import '../components/home/HomePage.css'
import '../components/ListingBrowse.css'
import '../components/browse/BrowseActiveFilterChips.css'
import { useBrowseFilters } from '../hooks/useBrowseFilters'
import { hasBrowseReturnPoint, useBrowseListings } from '../hooks/useBrowseListings'
import { revealBrowseAnchorIfOffscreen } from '../lib/scrollToBrowseAnchor'
import { useHomeRecentListings } from '../hooks/useHomeRecentListings'
import { useNearViewport } from '../hooks/useNearViewport'
import { useProfileBrowseLocation } from '../hooks/useProfileBrowseLocation'
import { useRegisterSiteHeader } from '../hooks/useRegisterSiteHeader'
import { useAuth } from '../hooks/useAuth'
import { usePageMeta } from '../hooks/usePageMeta'
import {
  getBrowseDistanceFilterProps,
  getBrowseFilterEmptyMessage,
} from '../lib/browseFilters'
import { trackEquipmentSearch } from '../lib/buyerConversionAnalytics'
import { CARDIO_CATEGORY_SLUGS } from '../lib/landingCategorySlugs'
import { buildBrowseNavPath, buildBrowseSearchPath } from '../lib/browseSearchNavigation'
import { fetchCategories } from '../lib/listings'
import { buildHomePageOpenGraph } from '../lib/homePageSeo'
import { DEFAULT_PAGE_DESCRIPTION } from '../lib/pageTitles'

// Bottom-of-page section: keep its carousel out of the initial download.
const HomeReviewsSection = lazy(() => import('../components/home/HomeReviewsSection'))

function HomePage() {
  usePageMeta({
    description: DEFAULT_PAGE_DESCRIPTION,
    canonicalPath: '/',
    openGraph: buildHomePageOpenGraph(),
  })
  const { user } = useAuth()
  const isLoggedIn = Boolean(user)
  const navigate = useNavigate()
  const { pathname, key } = useLocation()
  const [returningToListings] = useState(() => hasBrowseReturnPoint(key))
  const [searchParams, setSearchParams] = useSearchParams()
  const [recentReviews, setRecentReviews] = useState([])
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [reviewsError, setReviewsError] = useState('')
  const [reviewsRef, reviewsNearViewport] = useNearViewport()
  const [browseRef, browseNearViewport] = useNearViewport({ rootMargin: '600px' })

  const profileLocation = useProfileBrowseLocation()

  const profileCoordinates = useMemo(
    () =>
      profileLocation.hasCoordinates
        ? { latitude: profileLocation.latitude, longitude: profileLocation.longitude }
        : null,
    [profileLocation.hasCoordinates, profileLocation.latitude, profileLocation.longitude],
  )

  const [categories, setCategories] = useState([])
  const [categoriesReady, setCategoriesReady] = useState(false)

  const browse = useBrowseFilters(searchParams, setSearchParams, {
    categories,
    categoriesReady,
    profileCoordinates,
  })

  const revealHomeBrowseIfNeeded = useCallback(() => {
    revealBrowseAnchorIfOffscreen()
  }, [])

  // Logged-out visitors see the hero and recent listings first, so the
  // 24-card browse query can wait until they scroll toward it. Deep links that
  // already carry filters, and the signed-in feed, still load straight away.
  const browseEnabled =
    isLoggedIn || returningToListings || browseNearViewport || searchParams.toString().length > 0

  const {
    listings: recentListings,
    loading: recentLoading,
    error: recentError,
  } = useHomeRecentListings({ enabled: !isLoggedIn })

  const {
    listings,
    loading,
    loadingMore,
    hasMore,
    loadMore,
    rememberListing,
    error,
  } = useBrowseListings(browse.queryOptions, {
    sort: browse.queryOptions.sort,
    search: browse.queryOptions.search,
    hasLocationSearch: browse.hasLocationForSort,
    paginate: true,
    enabled: browseEnabled && (categoriesReady || !searchParams.has('category')),
  })

  useEffect(() => {
    let active = true

    async function loadCategories() {
      const { data, categoriesError } = await fetchCategories()

      if (!active) return

      if (!categoriesError) {
        setCategories(data ?? [])
      }

      setCategoriesReady(true)
    }

    loadCategories()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (isLoggedIn || !reviewsNearViewport) return undefined

    let active = true

    async function loadReviews() {
      const { fetchRecentReviews, getReviewErrorMessage } = await import('../lib/reviews')
      const { data, error: reviewsResultError } = await fetchRecentReviews({
        limit: 12,
        includeOrderListing: true,
      })

      if (!active) return

      if (reviewsResultError) {
        setReviewsError(getReviewErrorMessage(reviewsResultError))
        setRecentReviews([])
      } else {
        setRecentReviews(data ?? [])
      }

      setReviewsLoading(false)
    }

    loadReviews()

    return () => {
      active = false
    }
  }, [isLoggedIn, reviewsNearViewport])

  const handleSearchSubmit = useCallback(() => {
    trackEquipmentSearch(browse.search)
    navigate(buildBrowseSearchPath(browse.search))
  }, [browse.search, navigate])

  const handleRemoveFilterChip = useCallback(
    (removeKey, removeValue) => {
      browse.removeFilterChip(removeKey, removeValue)
      revealHomeBrowseIfNeeded()
    },
    [browse, revealHomeBrowseIfNeeded],
  )

  const handleHomeBrandClick = useCallback(
    (event) => {
      if (pathname !== '/') return

      event.preventDefault()

      if (browse.hasFilters) {
        browse.resetFilters()
      }

      window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    },
    [browse, pathname],
  )

  const siteHeaderConfig = useMemo(
    () => ({
      search: browse.search,
      onSearchChange: browse.setSearch,
      onSearchSubmit: handleSearchSubmit,
      categories,
      activeCategoryId: browse.categoryId,
      activeRating: browse.rating,
      activeSearch: browse.search,
      onNavSelect: null,
      onHomeBrandClick: handleHomeBrandClick,
      linkMode: true,
      categoryNavClassName: 'home-category-text-nav',
    }),
    [
      browse.search,
      browse.categoryId,
      browse.rating,
      browse.setSearch,
      categories,
      handleHomeBrandClick,
      handleSearchSubmit,
    ],
  )

  useRegisterSiteHeader(siteHeaderConfig)

  const showRows = !browse.hasFilters && browse.sort === 'newest'
  const recent = (isLoggedIn ? listings : recentListings).slice(0, 6)
  const shown = new Set(recent.map(item => item.id))
  const rows = [
    ['Cardio', CARDIO_CATEGORY_SLUGS],
  ].map(([title, categorySlugs]) => {
    const items = listings.slice(0, 24).filter(item =>
      !shown.has(item.id) && categorySlugs.includes(item.category?.slug)
    ).slice(0, 6)
    items.forEach(item => shown.add(item.id))
    return { title, items, href: buildBrowseNavPath({ categorySlugs }) }
  })
  const remaining = listings.filter(item => !shown.has(item.id))

  return (
    <div className={`home-page${isLoggedIn ? ' home-page--feed' : ''}`}>
      <HomeHeroCarousel isLoggedIn={isLoggedIn} />

      {showRows && (
        <>
          <HomeRecentListings listings={recent} loading={isLoggedIn ? loading : recentLoading}
            error={isLoggedIn ? error : recentError} />
          {rows.map(({title, items, href}) => items.length > 0 && (
            <HomeRecentListings key={title} id={'home_' + title} title={title} listings={items} href={href} />
          ))}
        </>
      )}

      <section
        id="browse"
        ref={browseRef}
        className={`home-browse${isLoggedIn ? ' home-browse--feed' : ''}`}
      >
        <div className="home-section__inner">
          <header className="home-browse__header"><h2 className="home-browse__title">{showRows ? "Explore equipment" : "Marketplace listings"}</h2></header>

          <ListingBrowseFilters
            activeChips={browse.activeChips}
            resultCount={loading || error ? null : listings.length + (hasMore ? "+" : "")}
            categories={categories}
            categoryId={browse.categoryId}
            categoryIds={browse.categoryIds}
            onCategoryChange={browse.setCategoryId}
            onToggleCategoryId={browse.toggleCategoryId}
            onClearCategories={browse.clearCategories}
            condition={browse.condition}
            conditions={browse.conditions}
            onConditionChange={browse.setCondition}
            onToggleCondition={browse.toggleCondition}
            onClearConditions={browse.clearConditions}
            brand={browse.brand}
            brands={browse.brands}
            onBrandChange={browse.setBrand}
            onToggleBrand={browse.toggleBrand}
            onClearBrands={browse.clearBrands}
            sort={browse.sort}
            onSortChange={browse.handleSortChange}
            minPrice={browse.minPrice}
            onMinPriceChange={browse.setMinPrice}
            maxPrice={browse.maxPrice}
            onMaxPriceChange={browse.setMaxPrice}
            panelFilterCount={browse.panelFilterCount}
            sortNotice={browse.sortNotice}
            idPrefix="home-browse"
            onApply={revealHomeBrowseIfNeeded}
            onReset={browse.resetFilters}
            {...getBrowseDistanceFilterProps(browse)}
          />

          <BrowseActiveFilterChips
            chips={browse.activeChips}
            onRemove={handleRemoveFilterChip}
            onReset={browse.resetFilters}
            showReset
          />

          <div id="browse-results" onClickCapture={rememberListing}>
            <ListingBrowseResults
              loading={loading || !browseEnabled}
              loadingMore={loadingMore}
              hasMore={hasMore}
              onLoadMore={loadMore}
              error={error}
              listings={showRows && remaining.length ? remaining : listings}
              hasFilters={browse.hasFilters}
              emptyMessage="No active listings yet. Check back soon or list your own equipment."
              emptyFilteredMessage={getBrowseFilterEmptyMessage(browse.committedFilters)}
              variant="home"
              showSectionHeader={false}
              searchTerm={browse.search}
              brand={browse.brands?.[0] || browse.brand || ''}
              locationLabel={browse.locationSearch || ''}
              onClearFilters={browse.resetFilters}
              itemListId="home_browse"
              itemListName="Homepage listings"
            />
          </div>
        </div>
      </section>

      <HomeDiscoverySection />

      {!isLoggedIn ? (
        <div ref={reviewsRef} className="home-reviews-slot">
          {reviewsNearViewport ? (
            <Suspense fallback={null}>
              <HomeReviewsSection
                reviews={recentReviews}
                loading={reviewsLoading}
                error={reviewsError}
              />
            </Suspense>
          ) : null}
        </div>
      ) : null}

      <HomepageWantedRequestFloatingTrigger />
    </div>
  )
}

export default HomePage
