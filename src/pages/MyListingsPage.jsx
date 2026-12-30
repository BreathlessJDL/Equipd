import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ListingAvailabilityReview from './ListingAvailabilityReview'
import { BuyNow, BuyNowAnnouncement } from '../components/BuyNow'
import ListingCard from '../components/ListingCard'
import '../components/ListingBrowse.css'
import { useAuth } from '../hooks/useAuth'
import { usePageTitle } from '../hooks/usePageTitle'
import { fetchMyListings, getListingErrorMessage, isHubManageableListing } from '../lib/listings'

function MyListingsPage() {
  usePageTitle('My Listings')
  const { user } = useAuth()
  const [params] = useSearchParams()
  const reviewing = params.get('review') === 'availability'
  const [listings, setListings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user?.id) return undefined

    let active = true

    async function loadListings() {
      setLoading(true)
      setError('')

      const { data, error: listingsError } = await fetchMyListings(user.id)

      if (!active) return

      if (listingsError) {
        setError(getListingErrorMessage(listingsError))
        setListings([])
        setLoading(false)
        return
      }

      setListings(data ?? [])
      setLoading(false)
    }

    loadListings()

    return () => {
      active = false
    }
  }, [user?.id])

  return (
    <section className="listing-browse">
      <header className="listing-browse__header">
        <h2 className="listing-browse__title">My listings</h2>
        <p className="listing-browse__lead">
          Manage your draft, active, and archived listings. Paid sales appear in Hub → Active sales.
        </p>
        <Link className="listing-browse__empty-link" to={reviewing ? '/my-listings' : '?review=availability'}>
          {reviewing ? 'Close availability review' : 'Confirm listing availability'}
        </Link>
      </header>

      {!reviewing && !loading && !error && user && (
        <BuyNowAnnouncement key={user.id} listings={listings} inListings />
      )}

      {reviewing && !loading && !error && user && listings.length > 0 && (
        <ListingAvailabilityReview key={user.id} listings={listings} sellerId={user.id} />
      )}

      {loading ? (
        <p className="listing-browse__message listing-browse__message--empty">Loading your listings…</p>
      ) : null}

      {!loading && error ? (
        <p className="listing-browse__message listing-browse__message--error" role="alert">
          {error}
        </p>
      ) : null}

      {!loading && !error && listings.length === 0 ? (
        <p className="listing-browse__message listing-browse__message--empty">
          You have not created any listings yet.{' '}
          <Link to="/listings/new" className="listing-browse__empty-link">
            List your equipment
          </Link>
        </p>
      ) : null}

      {!loading && !error && listings.length > 0 ? (
        <div className="listing-browse__grid">
          {listings.filter(isHubManageableListing).map((listing) => (
            <div className="bn-card" key={listing.id}>
              <ListingCard
                listing={listing}
                variant="home"
                showStatus
                primaryLinkTo={
                  listing.status === 'draft' ? `/listings/${listing.slug}/edit` : null
                }
              />
              {listing.status === 'active' && <BuyNow listing={listing} owner manage />}
            </div>
          ))}
        </div>
      ) : null}
    </section>
  )
}

export default MyListingsPage
