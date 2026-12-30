import { Link } from 'react-router-dom'
import ListingCard from '../ListingCard'
import ListingAnalyticsList from '../analytics/ListingAnalyticsList'
import HomeRecentListingsSkeleton from './HomeRecentListingsSkeleton'
import { EmptyState, ErrorState } from '../ui/UiState'

/** Widest grid shows four across; the rest can lazy-load. */
const ABOVE_FOLD_CARD_COUNT = 4

function HomeRecentListings({ listings, loading, error, title = 'Recently added', href = '/browse', id = 'home_recent' }) {
  return (
    <section className="home-recent" aria-labelledby={id}>
      <div className="home-section__inner">
        <div className="home-section__header home-section__header--row">
          <div>
            <h2 id={id} className="home-section__title">
              {title}
            </h2>
          </div>
          <Link to={href} className="home-section__link">
            View all &gt;
          </Link>
        </div>

        {loading && listings.length === 0 ? <HomeRecentListingsSkeleton /> : null}

        {!loading && error && listings.length === 0 ? (
          <ErrorState compact>{error}</ErrorState>
        ) : null}

        {!loading && !error && listings.length === 0 ? (
          <EmptyState compact>
            No listings yet. Check back soon or list your own equipment.
          </EmptyState>
        ) : null}

        {listings.length > 0 ? (
          <ListingAnalyticsList
            itemListId={id}
            itemListName={title}
            listings={listings}
          >
            <div className="home-listing-grid">
              {listings.map((listing, index) => (
                <ListingCard
                  key={listing.id}
                  listing={listing}
                  variant="home"
                  imagePriority={index < ABOVE_FOLD_CARD_COUNT}
                />
              ))}
            </div>
          </ListingAnalyticsList>
        ) : null}
      </div>
    </section>
  )
}

export default HomeRecentListings
