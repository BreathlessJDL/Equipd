import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import './ListingSaleMode.css'

export default function ListingSaleMode({ sellerId, quantity, disabled, selected, onChange }) {
  const [profile, setProfile] = useState(null)
  useEffect(() => {
    if (!sellerId) return
    let current = true
    async function check() {
      try {
        const { data } = await supabase.from('profiles').select('stripe_onboarding_complete')
          .eq('id', sellerId).single()
        if (current) setProfile({ sellerId, ready: data?.stripe_onboarding_complete })
      } catch {
        if (current) setProfile({ sellerId })
      }
    }
    check()
    return () => { current = false }
  }, [sellerId])

  const reason = Number(quantity) !== 1 ? 'Buy Now is available for single items only.'
    : !profile || profile.sellerId !== sellerId ? 'Checking payout setup…'
    : profile.ready === false ? 'Set up Stripe payouts to enable Buy Now. You can publish with offers now and switch on Buy Now later in My Listings.'
    : profile.ready !== true ? 'Payout status unavailable. You can publish with offers and check Buy Now options in My Listings.'
    : ''

  return <fieldset className="sale-mode" disabled={disabled}>
    <legend>How would you like to sell?</legend>
    <label><input type="radio" name="saleMode" checked={!selected} onChange={() => onChange(false)} />
      <span>Offers only<small>Agree a price with the buyer before checkout.</small></span>
    </label>
    <label><input type="radio" name="saleMode" checked={selected} disabled={!!reason} onChange={() => onChange(true)} />
      <span>Buy Now + offers<small>{reason || 'Buyers can order at your asking price or make an offer.'}</small></span>
    </label>
    {selected && <div className="sale-mode__terms">
      <strong>Confirm each order within 24 hours</strong>
      <p>We only charge the buyer after you confirm. A missed deadline pauses Buy Now for this item. Three seller cancellations disable Buy Now across your account. No cancellation fees.</p>
      <label><input type="checkbox" name="saleConsent" required />
        I confirm this item is available at the listed price, including any seller delivery I offer.</label>
    </div>}
  </fieldset>
}
