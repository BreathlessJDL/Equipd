import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { serializeBrowseQueryOptions } from '../lib/browseFilters'
import { DEFAULT_LISTINGS_PAGE_SIZE } from '../lib/constants'
import { normalizeBuyerCoordinates } from '../lib/listingDistance'
import { fetchActiveListings, getListingErrorMessage } from '../lib/listings'
import { applyListingSort, getEffectiveListingSort, getFetchListingSort } from '../lib/listingSort'

// Retain only page depth and a public card anchor, never listings or GPS data.
const returnPoints = new Map()

export function hasBrowseReturnPoint(key) {
  return returnPoints.has(key)
}

function mergeBrowseListings(existing, incoming) {
  if (!incoming?.length) return existing ?? []

  const seen = new Set((existing ?? []).map((listing) => listing.id))
  const merged = [...(existing ?? [])]

  for (const listing of incoming) {
    if (!listing?.id || seen.has(listing.id)) continue
    seen.add(listing.id)
    merged.push(listing)
  }

  return merged
}

export function useBrowseListings(
  queryOptions,
  {
    sort,
    search,
    hasLocationSearch,
    paginate = false,
    pageSize = DEFAULT_LISTINGS_PAGE_SIZE,
    enabled = true,
  } = {},
) {
  const { key } = useLocation()
  const navigation = useNavigationType()
  const point = paginate && navigation === 'POP' ? returnPoints.get(key) : null
  const [listings, setListings] = useState([])
  const [loading, setLoading] = useState(enabled)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const queryKey = useMemo(() => serializeBrowseQueryOptions(queryOptions), [queryOptions])
  const effectiveSort = useMemo(
    () => getEffectiveListingSort(sort, { hasLocationSearch }),
    [sort, hasLocationSearch],
  )
  const fetchSort = useMemo(
    () => getFetchListingSort(sort, { hasLocationSearch }),
    [sort, hasLocationSearch],
  )
  const buyerCoordinates = useMemo(() => {
    if (!hasLocationSearch) return null

    return normalizeBuyerCoordinates({
      latitude: queryOptions.buyerLatitude,
      longitude: queryOptions.buyerLongitude,
    })
  }, [hasLocationSearch, queryOptions.buyerLatitude, queryOptions.buyerLongitude])
  const fatalQueryKeyRef = useRef('')
  const hasLoadedRef = useRef(false)
  const listingsRef = useRef([])

  const requestId = useRef(0)
  // The serialized query drives reloads. Read the latest options and saved depth
  // once per load so consuming a return point does not restart page one.
  const readRequest = useEffectEvent(() => ({ options: queryOptions, count: point?.count ?? 0 }))

  function rememberListing(event) {
    const link = event.target.closest('a[href^="/listings/"]')
    if (!link || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const card = link.closest('article')
    if (!card) return
    if (returnPoints.size >= 20) returnPoints.delete(returnPoints.keys().next().value)
    returnPoints.set(key, {
      count: listings.length,
      href: link.getAttribute('href'),
      top: card.getBoundingClientRect().top,
      scroll: window.scrollY,
    })
  }

  useLayoutEffect(() => {
    if (!point || loading || !listings.length) return
    const link = Array.from(document.querySelectorAll('main .listing-browse__results article a[href], main #location-listings article a[href]'))
      .find((node) => node.getAttribute('href') === point.href)
    const card = link?.closest('article')
    const top = card ? window.scrollY + card.getBoundingClientRect().top - point.top : point.scroll
    window.scrollTo({ top, behavior: 'instant' })
    returnPoints.delete(key)
  }, [key, point, loading, listings])

  useEffect(() => {
    listingsRef.current = listings
  }, [listings])

  const sortListings = useCallback(
    (rows) =>
      applyListingSort(rows ?? [], effectiveSort, search, {
        hasLocationSearch,
        buyerCoordinates,
      }),
    [effectiveSort, search, hasLocationSearch, buyerCoordinates],
  )

  // Reset before rendering a disabled feed so stale results never flash on re-enable.
  const [wasEnabled, setWasEnabled] = useState(enabled)
  if (enabled !== wasEnabled) {
    setWasEnabled(enabled)
    setLoading(enabled)
    setLoadingMore(false)
    setHasMore(false)
    setError('')
    setListings([])
  }

  useEffect(() => {
    requestId.current += 1
    if (!enabled) {
      hasLoadedRef.current = false
      fatalQueryKeyRef.current = ''
      return undefined
    }

    let active = true

    if (fatalQueryKeyRef.current && fatalQueryKeyRef.current === queryKey) return undefined

    async function loadListings() {
      if (!hasLoadedRef.current) {
        setLoading(true)
      }
      setLoadingMore(false)
      setError('')

      try {
        // Replay page-sized requests so server limits and sort semantics stay intact.
        const { options, count } = readRequest()
        let data = []
        let listingsError
        let fullPage = false
        do {
          const result = await fetchActiveListings({
            ...options,
            sort: fetchSort,
            offset: data.length,
            limit: pageSize,
          })
          if (!active) return
          listingsError = result.error
          if (listingsError) break
          const batch = result.data ?? []
          data = data.concat(batch)
          fullPage = batch.length === pageSize
        } while (fullPage && data.length < count)

        if (listingsError) {
          fatalQueryKeyRef.current = queryKey
          setError(getListingErrorMessage(listingsError))
          setListings([])
          setHasMore(false)
          setLoading(false)
          hasLoadedRef.current = true
          return
        }

        fatalQueryKeyRef.current = ''
        const sorted = sortListings(count ? mergeBrowseListings([], data) : data)
        setListings(sorted)
        setHasMore(paginate && fullPage)
        setLoading(false)
        hasLoadedRef.current = true
      } catch (loadError) {
        if (!active) return

        console.warn('[browse] Listing load failed unexpectedly; keeping previous results if any.', loadError)
        fatalQueryKeyRef.current = ''
        setError('Something went wrong loading listings. Please try again.')
        setLoading(false)
        hasLoadedRef.current = true
      }
    }

    loadListings()

    return () => {
      active = false
    }
  }, [queryKey, fetchSort, sortListings, paginate, pageSize, enabled])

  const loadMore = useCallback(async () => {
    if (!paginate || loading || loadingMore || !hasMore) return

    const id = requestId.current
    setLoadingMore(true)
    setError('')

    try {
      const offset = listingsRef.current.length
      const { data, error: listingsError } = await fetchActiveListings({
        ...queryOptions,
        sort: fetchSort,
        offset,
        limit: pageSize,
      })

      if (id !== requestId.current) return
      if (listingsError) {
        setError(getListingErrorMessage(listingsError))
        setLoadingMore(false)
        return
      }

      const incoming = data ?? []
      setListings((current) => sortListings(mergeBrowseListings(current, incoming)))
      setHasMore(incoming.length === pageSize)
      setLoadingMore(false)
    } catch (loadError) {
      if (id !== requestId.current) return
      console.warn('[browse] Load more failed unexpectedly.', loadError)
      setError('Something went wrong loading more listings. Please try again.')
      setLoadingMore(false)
    }
  }, [paginate, loading, loadingMore, hasMore, queryOptions, fetchSort, sortListings, pageSize])

  return {
    listings,
    loading,
    loadingMore,
    hasMore: paginate && hasMore,
    loadMore,
    rememberListing,
    error,
  }
}
