import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { STRIPE_SETUP_SETTINGS_PATH } from '../lib/stripeConnectOnboarding'
import { calculateBuyerCheckoutTotals, formatBuyerProtectionPricePence as money } from '../lib/buyerProtection'
import { getAvailableFulfilmentMethods, FULFILMENT_METHOD_LABELS } from '../lib/fulfilmentMethods'
import './BuyNow.css'

async function purchase(action, id, options = {}) {
  const { data, error } = await supabase.functions.invoke('buy-now', { body: { action, id, ...options } })
  if (error || !data) throw new Error('Check My Hub for your order before trying again.')
  return data
}

export function BuyNow({ listing, owner, buyerProfile, requireAuth }) {
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef(null)
  const id = listing.id
  const price = listing.price_pence
  const { buyerTotalPence, buyerProtectionFeePence, sellerNetPence } = calculateBuyerCheckoutTotals(price)
  useEffect(() => {
    let active = true
    supabase.rpc('buy_now_status', { p_listing: id }).then(({ data }) => {
      if (active) setStatus(data)
    })
    return () => { active = false }
  }, [id, owner, price])
  if (!status || (!owner && !status.available)) return null
  const methods = getAvailableFulfilmentMethods(listing, { buyerProfile, forBuyerSelection: true })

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
        dialog.current.close()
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
    <button type="button" className={'buy-now-trigger listing-detail__button listing-detail__button--' + (owner ? 'secondary' : 'primary')}
      onClick={() => {
        if (!owner && !requireAuth('/listings/' + listing.slug)) return
        setError('')
        dialog.current.querySelector('form').reset()
        dialog.current.showModal()
      }}>
      {owner ? 'Selling options · ' + (status.available ? 'Buy Now + offers' : 'Offers only') : 'Buy Now · ' + money(buyerTotalPence)}
    </button>
    <dialog ref={dialog} className="buy-now-dialog" aria-labelledby="purchase-heading">
      <form className="buy-now" onSubmit={submit}>
        <h2 id="purchase-heading">{owner ? 'Selling options' : 'Buy Now'}</h2>
        <strong>{listing.title}</strong>
        {owner ? <>
          <label><input name="sale" type="radio" value="offers" defaultChecked={!status.available} /> Offers only</label>
          <label><input name="sale" type="radio" value="both" defaultChecked={status.available} disabled={!status.eligible} /> Buy Now + offers</label>
          {!status.onboarded && <Link to={STRIPE_SETUP_SETTINGS_PATH}>Complete Stripe payout setup to enable Buy Now</Link>}
          {status.strikes >= 3 ? <p>Buy Now disabled after three cancellations. You can still accept offers.</p>
            : !status.eligible ? <p>Buy Now requires an active, single-item listing with a photo and completed payout setup.</p>
            : <>
              <p>You receive {money(sellerNetPence)} after the 2% seller fee on a full-price sale.</p>
              <p>Buyers can order immediately. Confirm within 24 hours and remove the listing if sold elsewhere. A missed deadline pauses Buy Now. Three seller cancellations disable it. No cancellation fees.</p>
              <p>Seller cancellations: {status.strikes} of 3</p>
              <label><input type="checkbox" name="consent" /> I confirm this equipment is available and will fulfil Buy Now orders at the listed price, including any seller delivery I offer.</label>
            </>}
        </> : <>
          <p>{money(price)} + {money(buyerProtectionFeePence)} Buyer Protection</p>
          <strong>Total today for authorisation: {money(buyerTotalPence)}</strong>
          {methods.map(method => <label key={method}><input name="method" type="radio" required
            defaultChecked={methods.length === 1} value={method} /> {FULFILMENT_METHOD_LABELS[method]}</label>)}
          {!methods.length && <p>No eligible fulfilment method. Check your location or contact the seller.</p>}
          <p>Buyer-arranged courier costs are separate. Seller delivery, if available, is included. Your bank will reserve the total. We only charge you if the seller confirms within 24 hours. Otherwise we release the hold. Your bank may take time to update your balance.</p>
        </>}
        {error && <p role="alert">{error}</p>}
        <button className="listing-detail__button listing-detail__button--primary" disabled={busy || (!owner && !methods.length)}>
          {busy ? 'Please wait…' : owner ? 'Save selling options' : 'Continue to Stripe'}
        </button>
        <button type="button" disabled={busy} onClick={() => dialog.current.close()}>Back</button>
      </form>
    </dialog>
  </>
}

export function BuyNowHub() {
  const [rows, setRows] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let active = true
    let timer
    async function load() {
      const { data, error } = await supabase.rpc('my_buy_now')
      if (!active || error) return
      setRows(data)
      if (data.some(r => !['paid','cancelled'].includes(r.state))) timer = setTimeout(load, 15000)
    }
    load()
    return () => { active = false; clearTimeout(timer) }
  }, [refresh])
  async function decide(row, action) {
    if (action === 'decline' && !window.confirm('Cancel this order and archive the listing? This counts as one strike. Three disable Buy Now. No fee applies.')) return
    setBusy(true)
    setError('')
    try {
      await purchase(action, row.id)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
      setRefresh(v => v+1)
    }
  }
  return <>
    {error && <p role="alert">{error}</p>}
    {rows.filter(row => row.state === 'paid').length > 0 && <details className="buy-now buy-now-order">
      <summary>Buy Now order history</summary>
      {rows.filter(row => row.state === 'paid').map(row =>
        <p key={row.id}><Link to={'/orders/'+row.order_id}>{row.title} · {row.side === 'seller' ? 'Sold' : 'Purchased'} · View order</Link></p>)}
    </details>}
    {rows.filter(row => row.state !== 'paid').map(row => <section key={row.id} className="buy-now buy-now-order">
      <strong>Buy Now · {row.title}</strong>
      <span>{FULFILMENT_METHOD_LABELS[row.method]} · {row.side==='seller'
        ? 'You receive '+money(row.price_pence-row.seller_fee)
        : 'Total '+money(row.price_pence+row.protection)}</span>
      {row.state==='checkout' && <>
        <p>Checking authorisation. Unfinished checkout reservations expire automatically.</p>
        <button disabled={busy} onClick={() => decide(row,'refresh')}>Check payment status</button>
      </>}
      {row.state==='authorised' && <>
        <p>Card authorised. Seller confirmation due by {new Date(row.deadline).toLocaleString('en-GB')}. Payment has not been collected.</p>
        {row.side==='seller' && <>
          <p>Confirm only if available. Wait for payment confirmation before handover.</p>
          <button className="listing-detail__button listing-detail__button--primary" disabled={busy}
            onClick={() => decide(row,'confirm')}>Confirm availability and collect payment</button>
          <button disabled={busy} onClick={() => decide(row,'decline')}>Unavailable · cancel order</button>
        </>}
      </>}
      {row.state==='capturing' && <p>Collecting payment. Please wait before handover.</p>}
      {row.state==='cancelling' && <p>Releasing payment hold…</p>}

      {row.state==='cancelled' && <p>Cancelled. No payment collected.</p>}
    </section>)}
  </>
}
