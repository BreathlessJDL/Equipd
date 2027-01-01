import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DIRECTORY_PATH } from '../lib/listingDirectory'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import MarketplaceBrowseShell from '../components/browse/MarketplaceBrowseShell'
import BrowseActiveFilterChips from '../components/browse/BrowseActiveFilterChips'
import HomeDiscoverySection from '../components/home/HomeDiscoverySection'
import ListingBrowseFilters from '../components/ListingBrowseFilters'
import ListingBrowseResults from '../components/ListingBrowseResults'
import '../components/home/HomePage.css'
import '../components/ListingBrowse.css'
import '../components/browse/BrowseActiveFilterChips.css'
import { useBrowseFilters } from '../hooks/useBrowseFilters'
import { useBrowseListings } from '../hooks/useBrowseListings'
import { useBrowseScrollAfterFilterChange } from '../hooks/useBrowseScrollAfterFilterChange'
import { useProfileBrowseLocation } from '../hooks/useProfileBrowseLocation'
import { useRegisterSiteHeader } from '../hooks/useRegisterSiteHeader'
import { usePageMeta } from '../hooks/usePageMeta'
import {
  getBrowseDistanceFilterProps,
  getBrowseFilterEmptyMessage,
} from '../lib/browseFilters'
import {
  BROWSE_PAGE_META_DESCRIPTION,
  BROWSE_PAGE_META_TITLE,
  BROWSE_PATH,
} from '../lib/browsePageSeo'
import { trackEquipmentSearch } from '../lib/buyerConversionAnalytics'
import { fetchCategories } from '../lib/listings'
import './BrowsePage.css'

const shortcuts = [
  ['All equipment'],
  ['Treadmills', 'treadmill'],
  ['Bikes', 'upright-bikes', 'spin-bikes', 'recumbent-bikes', 'assault-bike', 'upper-body-bikes'],
  ['Rowers', 'rowers'],
  ['Crosstrainers', 'crosstrainers'],
  ['Multi-gyms', 'multi-gyms'],
  ['Dumbbells', 'dumbbells'],
  ['Benches', 'bench'],
]

function CategoryShortcuts({ categories, browse }) {
  return (
    <div className="market-shortcuts" role="group" aria-label="Quick equipment filters">
      {shortcuts.map(([label, ...slugs]) => {
        const ids = categories.filter(({ slug }) => slugs.includes(slug)).map(({ id }) => id)
        if (slugs.length && !ids.length) return null
        const selected = ids.length === browse.categoryIds.length &&
          ids.every(id => browse.categoryIds.includes(id))
        return (
          <button key={label} type="button" aria-pressed={selected}
            onClick={() => browse.setCategoryIds(ids)}>
            {label}
          </button>
        )
      })}
    </div>
  )
}

function BrowsePage() {
  usePageMeta({
    title: BROWSE_PAGE_META_TITLE,
    description: BROWSE_PAGE_META_DESCRIPTION,
    canonicalPath: BROWSE_PATH,
    robotsContent: 'index, follow, max-image-preview:large',
  })
  const [searchParams, setSearchParams] = useSearchParams()
  const resultsRef = useRef(null)
  const directoryRef = useRef(null)
  const { hash } = useLocation()
  const showDirectory = hash === '#locations'

  useEffect(() => {
    if (showDirectory) directoryRef.current?.focus()
  }, [showDirectory])
  const [categories, setCategories] = useState([])
  const [categoriesReady, setCategoriesReady] = useState(false)

  const profileLocation = useProfileBrowseLocation()

  const profileCoordinates = useMemo(
    () =>
      profileLocation.hasCoordinates
        ? { latitude: profileLocation.latitude, longitude: profileLocation.longitude }
        : null,
    [profileLocation.hasCoordinates, profileLocation.latitude, profileLocation.longitude],
  )

  const browse = useBrowseFilters(searchParams, setSearchParams, {
    categories,
    categoriesReady,
    profileCoordinates,
  })

  const { requestBrowseScroll } = useBrowseScrollAfterFilterChange(searchParams.toString())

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
    enabled: categoriesReady || !searchParams.has('category'),
  })

  useEffect(() => {
    let active = true

    async function loadCategories() {
      const { data, error: categoriesError } = await fetchCategories()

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

  const handleRemoveFilterChip = useCallback(
    (removeKey, removeValue) => {
      browse.removeFilterChip(removeKey, removeValue)
      requestBrowseScroll()
    },
    [browse, requestBrowseScroll],
  )

  const handleNavSelect = useCallback(
    ({ categoryId, rating, search }) => {
      browse.applyNavSelection({ categoryId, rating, search })
      requestBrowseScroll()
    },
    [browse, requestBrowseScroll],
  )

  const handleSearchSubmit = useCallback(() => {
    trackEquipmentSearch(browse.search)
    browse.flushFilters()
    requestBrowseScroll()
  }, [browse, requestBrowseScroll])

  const siteHeaderConfig = useMemo(
    () => ({
      search: browse.search,
      onSearchChange: browse.setSearch,
      onSearchSubmit: handleSearchSubmit,
      categories,
      activeCategoryId: browse.categoryId,
      activeRating: browse.rating,
      activeSearch: browse.search,
      onNavSelect: handleNavSelect,
      linkMode: false,
      categoryNavClassName: '',
    }),
    [browse.search, browse.categoryId, browse.rating, browse.setSearch, categories, handleSearchSubmit, handleNavSelect],
  )

  useRegisterSiteHeader(siteHeaderConfig)

  return (
    <MarketplaceBrowseShell>
      <section className="listing-browse market-browse">
        <div className="listing-browse__shell">
          {showDirectory && (
            <div id="locations" ref={directoryRef} tabIndex={-1} aria-label="Location directory">
              <HomeDiscoverySection directory />
            </div>
          )}

          <div className="market-layout" id="browse-filters-anchor">
            <h1>Browse equipment</h1>
            <CategoryShortcuts categories={categories} browse={browse} />
            <ListingBrowseFilters
              rating={browse.rating}
              onRatingChange={browse.setRating}
              activeChips={browse.activeChips}
              idPrefix="browse"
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
              onApply={requestBrowseScroll}
              onReset={browse.resetFilters}
              {...getBrowseDistanceFilterProps(browse)}
            />

            <div className="market-results">
              <BrowseActiveFilterChips
                chips={browse.activeChips}
                onRemove={handleRemoveFilterChip}
                onReset={browse.resetFilters}
                showReset
              />

              <div ref={resultsRef} onClickCapture={rememberListing}>
                <ListingBrowseResults
                  loading={loading}
                  loadingMore={loadingMore}
                  hasMore={hasMore}
                  onLoadMore={loadMore}
                  error={error}
                  listings={listings}
                  hasFilters={browse.hasFilters}
                  emptyMessage="No active listings yet. Check back soon or list your own equipment."
                  emptyFilteredMessage={getBrowseFilterEmptyMessage(browse.committedFilters)}
                  showSectionHeader={false}
                  variant="home"
                  searchTerm={browse.search}
                  brand={browse.brands?.[0] || browse.brand || ''}
                  locationLabel={browse.locationSearch || ''}
                  onClearFilters={browse.resetFilters}
                  itemListId="browse"
                  itemListName="Browse listings"
                />
              </div>
            </div>
          </div>

          <div className="listing-browse__directory">
            <Link to={DIRECTORY_PATH}>All listings by category <span aria-hidden="true">→</span></Link>
          </div>
          {!showDirectory && (
            <div className="listing-browse__location-discovery">
              <HomeDiscoverySection directory />
            </div>
          )}

        </div>
      </section>
    </MarketplaceBrowseShell>
  )
}

export default BrowsePage
