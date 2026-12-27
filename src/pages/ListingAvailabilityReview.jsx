import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import './ListingAvailabilityReview.css'

function AvailabilityRow({ listing, confirmedAt }) {
  const [stamp, setStamp] = useState(confirmedAt)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function confirm() {
    setPending(true)
    setFailed(false)
    try {
      const { data, error } = await supabase.rpc('confirm_listing_availability', { p_listing_id: listing.id })
      if (error || !data) throw new Error()
      setStamp(data)
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <li className="availability-review__row">
      <div>
        <strong>{listing.title}</strong>
        <div role="status">
          {failed ? 'Could not confirm. Check the listing is still active and try again.' :
            stamp ? 'Confirmed ' + new Date(stamp).toLocaleDateString('en-GB') : 'Awaiting confirmation'}
        </div>
      </div>
      <button type="button" onClick={confirm} disabled={pending}
        aria-label={'Still available — ' + listing.title}>
        {pending ? 'Confirming…' : 'Still available'}
      </button>
      <Link to={`/listings/${listing.slug}/edit#listing-manage-title`}>Sold elsewhere or remove</Link>
    </li>
  )
}

export default function ListingAvailabilityReview({ listings, sellerId }) {
  const [dates, setDates] = useState(null)
  useEffect(() => {
    let active = true
    supabase.from('listing_availability_confirmations').select('listing_id, confirmed_at')
      .eq('seller_id', sellerId).then(({ data, error }) => {
        if (active) setDates(error ? false : Object.fromEntries(data.map(row => [row.listing_id, row.confirmed_at])))
      })
    return () => { active = false }
  }, [sellerId])

  if (dates === null) return <p role="status">Loading availability…</p>
  if (!dates) return <p role="alert">Unable to load confirmations. Please refresh to retry.</p>

  const eligible = listings.filter(item => item.status === 'active' && item.quantity_available > 0 &&
    !item.quantity_reserved && !item.is_test_data && item.source !== 'import')
  const lastCheck = item => Date.parse(dates[item.id] || item.published_at || item.created_at)
  return (
    <section className="availability-review">
      <h3>Is your equipment still available?</h3>
      {eligible.length ? (
        <ul>
          {eligible.sort((a, b) => lastCheck(a) - lastCheck(b)).map(item =>
            <AvailabilityRow key={item.id} listing={item} confirmedAt={dates[item.id]} />
          )}
        </ul>
      ) : <p>No available listings to confirm.</p>}
    </section>
  )
}
