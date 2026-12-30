import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { STRIPE_SETUP_SETTINGS_PATH } from '../lib/stripeConnectOnboarding'
import { calculateBuyerCheckoutTotals, formatBuyerProtectionPricePence as money } from '../lib/buyerProtection'
import { getAvailableFulfilmentMethods, FULFILMENT_METHOD_LABELS } from '../lib/fulfilmentMethods'
import { BuyNowPanel, PanelTitle } from './BuyNowPanel'

async function purchase(action, id, options = {}) {
  const { data, error } = await supabase.functions.invoke('buy-now', { body: { action, id, ...options } })
  if (error || !data) throw new Error('We couldn’t confirm that change. Check My Hub before trying again.')
  return data
}

export function BuyNowAnnouncement({ listings, inListings = false }) {
  const [offer, setOffer] = useState(null)
  const [dismissed, dismiss] = useState(false)
  const candidate = listings.some(isSingleItem)
  useEffect(() => {
    const hide = () => dismiss(true)
    window.addEventListener('equipd:buy-now-enabled', hide)
    return () => window.removeEventListener('equipd:buy-now-enabled', hide)
  }, [])
  useEffect(() => {
    if (!candidate || dismissed) return
    let current = true
    async function check() {
      try {
        const { data, error } = await supabase.rpc('my_buy_now_announcement')
        if (current) setOffer(error ? null : data)
      } catch {
        if (current) setOffer(null)
      }
    }
    check()
    return () => { current = false }
  }, [candidate, dismissed, listings])

  if (dismissed || !offer || !listings.some(l => l.id === offer.listing_id && isSingleItem(l))) return null
  const focusOptions = () => {
    const button = document.getElementById('buy-options-' + offer.listing_id)
    button?.focus({ preventScroll: true })
    button?.scrollIntoView({ block: 'center' })
  }
  return <section className="bn-prompt bn-announcement" aria-label="Buy Now for sellers">
    <div>
      <span className="bn-label">New for sellers</span>
      <h3>Buy Now is here</h3>
      <p>{offer.ready
        ? 'Let buyers order at your asking price while you keep taking offers. You have 24 hours to confirm each order.'
        : 'Set up Stripe payouts, then choose which items buyers can order at your asking price. You can still take offers.'}</p>
    </div>
    {!offer.ready
      ? <Link className="bn-primary" to={STRIPE_SETUP_SETTINGS_PATH}>Set up payouts <span aria-hidden="true">→</span></Link>
      : inListings
        ? <button type="button" className="bn-primary" onClick={focusOptions}>Find selling options <span aria-hidden="true">↓</span></button>
        : <Link className="bn-primary" to="/my-listings">Review my listings <span aria-hidden="true">→</span></Link>}
    <button type="button" className="bn-hide" aria-label="Dismiss Buy Now announcement" onClick={() => dismiss(true)}>×</button>
  </section>
}

function isSingleItem(listing) {
  return listing.status === 'active' && listing.source !== 'import' && listing.quantity_total === 1
}

export function PayoutPrompt({ published = false }) {
  return <section className={'bn-prompt' + (published ? ' bn-compact' : '')}>
    <div>
      <span className="bn-label">Seller payouts</span>
      <h3>Give buyers the option to buy now</h3>
      <p>Set up payouts with Stripe, then switch on Buy Now for eligible items in My Listings. Offers stay open.</p>
    </div>
    <Link className="bn-primary" to={STRIPE_SETUP_SETTINGS_PATH}>Set up payouts <span aria-hidden="true">→</span></Link>
  </section>
}

async function readStatus(id) {
  const {data,error} = await supabase.rpc('buy_now_status', { p_listing:id })
  if (error || !data) throw new Error('Selling options are temporarily unavailable. Please try again.')
  return data
}

export function PublishedPayoutPrompt({ listing }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    let active = true
    if (isSingleItem(listing)) readStatus(listing.id).then(status => {
      if (active) setShow(status.onboarded === false && status.strikes < 3)
    }).catch(() => {})
    return () => { active = false }
  }, [listing])
  return show ? <PayoutPrompt published /> : null
}

function SellingChoices({ listing, status, net }) {
  const [both, setBoth] = useState(status.available)
  const restricted = status.strikes >= 3
  const multi = listing.quantity_total > 1
  return <>
    <fieldset className="bn-options">
      <legend>How can buyers purchase?</legend>
      <label><input name="sale" type="radio" value="offers" checked={!both} onChange={() => setBoth(false)} />Offers only</label>
      <label><input name="sale" type="radio" value="both" checked={both} disabled={!status.eligible} onChange={() => setBoth(true)} />Buy Now + offers</label>
    </fieldset>
    {restricted ? <p className="bn-note">Buy Now is disabled after three seller cancellations. You can still accept offers.</p>
      : multi ? <p className="bn-note">Buy Now is available for single items only. You can still take offers for this listing.</p>
      : !status.onboarded ? <div className="bn-note">Connect your payout account before enabling Buy Now.
        <Link className="bn-primary" to={STRIPE_SETUP_SETTINGS_PATH}>Set up payouts with Stripe →</Link></div>
      : !status.eligible ? <p className="bn-note">Check that this is an active, single-item listing with a photo and completed payout setup.</p>
      : <>
        <div className="bn-row bn-total"><span>You receive <small>After the 2% fee at full price</small></span><strong>{money(net)}</strong></div>
        {status.enabled && !status.available && <p className="bn-note">Choose Buy Now + offers and reconfirm availability to resume Buy Now.</p>}
        <div className="bn-note">
          <strong>Confirm within 24 hours</strong>
          Buyers can order at your asking price. A missed deadline releases the hold and pauses Buy Now on this item.
          <p>Seller cancellations · {status.strikes} of 3</p>
          Three cancellations disable Buy Now across your account. No cancellation fee.
        </div>
        {both && <label className="bn-consent"><input type="checkbox" name="consent" />I confirm this item is available at the listed price, including any seller delivery I offer.</label>}
      </>}
  </>
}

function PurchaseChoices({ listing, buyerProfile, totals, busy }) {
  const methods = getAvailableFulfilmentMethods(listing, { buyerProfile, forBuyerSelection:true })
  const [choice, setChoice] = useState('')
  const selected = methods.length === 1 ? methods[0] : choice
  return <>
    <div className="bn-prices">
      <div className="bn-row">Asking price <span>{money(listing.price_pence)}</span></div>
      <div className="bn-row">Buyer Protection <span>{money(totals.buyerProtectionFeePence)}</span></div>
      <div className="bn-row bn-total">Card hold <strong>{money(totals.buyerTotalPence)}</strong></div>
    </div>
    {methods.length ? <fieldset className="bn-options"><legend>How will you get it?</legend>
      {methods.map(method => <label key={method}><input name="method" type="radio" required
        checked={selected === method} onChange={() => setChoice(method)} value={method} />
        {method === 'buyer_courier' ? 'Arrange my own courier' : FULFILMENT_METHOD_LABELS[method]}</label>)}
    </fieldset> : <p>No eligible collection or delivery option. Check your location or message the seller.</p>}
    {selected === 'buyer_courier' && <small>You book and pay for your own courier separately.</small>}
    {selected === 'seller_delivery' && <small>Seller delivery is included in the asking price.</small>}
    <div className="bn-note"><strong>When will I be charged?</strong>
      Your bank reserves the total. We charge you only if the seller confirms within 24 hours. Otherwise we release the hold. Your bank may take a few days to update your balance.</div>
    <button className="bn-primary" disabled={busy || !methods.length}>{busy ? 'Opening checkout…' : 'Continue to Stripe'}</button>
  </>
}

export function BuyNow({ listing, owner, buyerProfile, requireAuth, manage = false }) {
  const [status, setStatus] = useState(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const id = listing.id
  const price = listing.price_pence
  const totals = calculateBuyerCheckoutTotals(price)
  useEffect(() => {
    if (manage) return
    let active = true
    readStatus(id).then(data => { if (active) setStatus(data) }).catch(() => {})
    return () => { active = false }
  }, [id, owner, price, manage])

  if (!manage && (!status || (!owner && !status.available))) return null

  async function show() {
    if (!owner && !requireAuth('/listings/' + listing.slug)) return
    setError('')
    if (manage) {
      setBusy(true)
      try {
        const data = await readStatus(id)
        if (typeof data.eligible !== 'boolean') throw new Error('Only the listing owner can change selling options.')
        setStatus(data)
      } catch (e) {
        setError(e.message)
        return
      } finally { setBusy(false) }
    }
    setOpen(true)
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      if (owner) {
        const enable = form.get('sale') === 'both'
        if (enable && !form.has('consent')) throw new Error('Please confirm availability first.')
        const result = await supabase.rpc('set_buy_now', { p_listing: id, p_enable: enable, p_price: price })
        if (result.error) throw new Error('Check your price, availability and Stripe payout setup.')
        setStatus({ ...status, enabled: enable, available: enable })
        if (enable && manage) window.dispatchEvent(new Event('equipd:buy-now-enabled'))
        setOpen(false)
      } else {
        const { url } = await purchase('start', id, { method: form.get('method'), price })
        if (new URL(url).origin !== 'https://checkout.stripe.com') throw new Error('Check your checkout in My Hub.')
        window.location.assign(url)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button id={manage ? 'buy-options-' + id : undefined} type="button" disabled={busy} aria-haspopup="dialog"
      className={manage ? 'bn-manage' : 'buy-now-trigger listing-detail__button listing-detail__button--' + (owner ? 'secondary' : 'primary')}
      onClick={show}>
      {manage ? (busy ? 'Checking…' : 'Buy Now options' + (status ? (status.available ? ' · On' : ' · Off') : ''))
        : owner ? 'Selling options · ' + (status.available ? 'Buy Now + offers' : 'Offers only') : 'Buy Now · ' + money(totals.buyerTotalPence)}
    </button>
    {!open && error && <span role="alert">{error}</span>}
    {open && <BuyNowPanel busy={busy} icon={owner ? 'tag' : 'box'} label={owner ? 'Seller settings' : 'Secure checkout'}
      title={owner ? 'Selling options' : 'Buy Now'} close={() => { setOpen(false); setError('') }}>
      <form className="bn-form" onSubmit={submit}>
        <div className="bn-item">{listing.title}</div>
        {owner ? <SellingChoices listing={listing} status={status} net={totals.sellerNetPence} />
          : <PurchaseChoices listing={listing} buyerProfile={buyerProfile} totals={totals} busy={busy} />}
        {error && <p className="bn-error" role="alert">{error}</p>}
        {owner && (status.eligible || status.enabled) && <button className="bn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save selling options'}</button>}
      </form>
    </BuyNowPanel>}
  </>
}


const stages = {
  checkout: 'Checking card authorisation',
  authorised: 'Card authorised',
  capturing: 'Collecting payment',
  cancelling: 'Releasing the card hold',
  cancelled: 'Order cancelled',
}

export function BuyNowHub() {
  const [rows, setRows] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [declineId, setDeclineId] = useState(null)
  const cancelling = rows.find(row => row.id === declineId && !row.expired && row.state === 'authorised')
  useEffect(() => {
    let active = true
    let timer
    async function load() {
      const { data, error } = await supabase.rpc('my_buy_now')
      if (!active) return
      if (error) {
        setError('Couldn’t refresh Buy Now orders. Check your connection and retry.')
        return
      }
      const now = Date.now()
      setRows(data.map(row => ({ ...row, expired: row.state === 'authorised' && Date.parse(row.deadline) <= now })))
      if (data.some(r => !['paid','cancelled'].includes(r.state))) timer = setTimeout(load, 15000)
    }
    load()
    return () => { active = false; clearTimeout(timer) }
  }, [refresh])
  function reload() {
    setError('')
    setRefresh(v => v + 1)
  }
  async function decide(row, action) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await purchase(action, row.id)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
      setDeclineId(null)
      setRefresh(v => v + 1)
    }
  }
  const history = rows.filter(row => row.state === 'paid')
  return <>
    {error && <div className="bn-error" role="alert">{error} <button onClick={reload}>Refresh orders</button></div>}
    {rows.filter(row => row.state !== 'paid').map(row => {
      const seller = row.side === 'seller'
      const expired = row.expired
      return <section key={row.id} className="bn-order">
        <PanelTitle icon={row.state === 'authorised' ? 'clock' : 'box'} label={'Buy Now · ' + (seller ? 'Sale' : 'Purchase')}>
          {expired ? 'Confirmation period ended' : stages[row.state]}
        </PanelTitle>
        <div className="bn-row bn-item"><div>{row.title}<small>{FULFILMENT_METHOD_LABELS[row.method]}</small></div>
          <div>{money(seller ? row.price_pence-row.seller_fee : row.price_pence+row.protection)}
            <small>{seller ? 'Net sale' : 'Total'}</small></div></div>
        {row.state === 'checkout' && <>
          <p>Waiting for Stripe. Unfinished reservations expire automatically.</p>
          <button className="bn-secondary" disabled={busy} onClick={() => decide(row,'refresh')}>Check payment status</button>
        </>}
        {row.state === 'authorised' && !expired && <>
          <div className="bn-note"><strong>{seller ? 'Confirm' : 'Seller to confirm'} by {new Date(row.deadline).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</strong>
            {seller ? 'Confirm only if the item is available. Wait for payment confirmation before handover.' : 'Your card has not been charged. If the seller doesn’t confirm in time, we’ll release the hold.'}</div>
          {seller && <div className="bn-decisions">
            <button className="bn-primary" disabled={busy} onClick={() => decide(row,'confirm')}>Confirm availability and collect payment</button>
            <button className="bn-secondary" disabled={busy} onClick={() => setDeclineId(row.id)}>Unavailable · cancel order</button>
          </div>}
        </>}
        {expired && <p>Checking the final payment status. Please wait before handover.</p>}
        {row.state === 'capturing' && <p>Wait for payment confirmation before handover.</p>}
        {row.state === 'cancelling' && <p>Your bank may take a few days to update the balance.</p>}
        {row.state === 'cancelled' && <p>No payment was collected.</p>}
      </section>
    })}
    {history.length > 0 && <details className="bn-history">
      <summary>Buy Now order history</summary>
      {history.map(row => <Link key={row.id} to={'/orders/'+row.order_id}>{row.title}<span>View order →</span></Link>)}
    </details>}
    {cancelling && <BuyNowPanel icon="info" label="Seller decision" title="Cancel this order?" busy={busy} close={() => setDeclineId(null)}>
      <div className="bn-item">{cancelling.title}</div>
      <p>We’ll release the buyer’s card hold and archive this listing. There’s no cancellation fee.</p>
      <div className="bn-note"><strong>This counts as one strike</strong>Three seller cancellations disable Buy Now across your account. Offers remain available.</div>
      <button className="bn-secondary" disabled={busy} onClick={() => setDeclineId(null)}>Keep order</button>
      <button className="bn-primary bn-danger" disabled={busy} onClick={() => decide(cancelling,'decline')}>Cancel order and archive listing</button>
    </BuyNowPanel>}
  </>
}
