import { ReceiptAmount, ReceiptAction } from './HubReceipt'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { HUB_ATTENTION_DISPLAY } from '../../lib/hubNeedsAttention'
import { getHubItemStatusBadge } from '../../lib/hubItemStatus'
import { formatPricePence } from '../../lib/listings'
import { isSellerCounterOffer } from '../../lib/offers'
import { getOfferOrder } from '../../lib/orders'
import { isAcceptedOfferAwaitingPayment } from '../../lib/payments'
import { getProfileDisplayName } from '../../lib/profiles'
import UserAvatar from '../UserAvatar'
import Icon from './HubOverviewIcon'
import { HubItemThumbnail } from './HubItemRow'
import './HubDesktop.css'

function Badge({ count }) {
  return count > 0 ? <b className="stream-badge">{count}</b> : null
}

export function HubSidebar({ section: current, profile, sectionBadges, counts, onNavigate, notifications, unreadCount }) {
  function item(icon, label, section, count = sectionBadges[section]) {
    const body = <><Icon icon={icon} />{label}<Badge count={count} /></>
    return section.startsWith('/')
      ? <Link to={section}>{body}</Link>
      : <button type="button" aria-current={current === section ? "page" : undefined} onClick={() => onNavigate(section)}>{body}</button>
  }

  return (
    <nav className="stream-nav" aria-label="Hub navigation">
      <Link className="stream-member" to="/profile">
        <UserAvatar profile={profile} />
        <span>{getProfileDisplayName(profile)}<small>{profile?.location && profile.location + ' · '}View profile</small></span>
      </Link>
      <Link to="/hub" aria-current={current === "summary" ? "page" : undefined}><Icon icon="home" />Overview</Link>
      {item('offers', 'My offers', 'offers')}
      {item('message', 'Messages', '/messages', unreadCount)}
      {item('notification', 'Notifications', '/notifications', notifications)}
      <h3>Shopping</h3>
      {item('saved', 'Saved listings', 'saved', counts.savedListings)}
      {item('buying', 'Buying', 'buying')}
      {item('orders', 'Orders', 'orders')}
      {item('wanted', 'My Wanted Equipment', 'wanted')}
      <h3>Selling</h3>
      {item('listings', 'My listings', 'listings', counts.activeListings)}
      {item('selling', 'Selling', 'selling')}
      {item('add', 'List equipment', '/listings/new')}
      {item('trend', 'Equipment Values', '/valuation')}
      <h3>Account</h3>
      {item('reviews', 'Reviews', 'reviews')}
      {item('settings', 'Settings', '/settings')}
      {item('help', 'Help Centre', '/help')}
      {item('support', 'Contact Support', '/support')}
    </nav>
  )
}

function Panel({ title, count, action, children }) {
  return (
    <section className="stream-panel">
      <header><h3>{title} <Badge count={count} /></h3>{action}</header>
      {children}
    </section>
  )
}

function Expand({ open, toggle }) {
  return (
    <button type="button" aria-expanded={open} onClick={() => toggle(!open)}>
      {open ? 'Show less' : 'View all'} <Icon icon="chevron" />
    </button>
  )
}

// Compact, full-row links on the overview only. Detail pages keep the full receipts.
function OverviewRow({ media, title, meta, note, status, date, actions, amount, tone }) {
  return <div className="overview-entry" data-tone={status ? tone : undefined}>
    {media && <div className="overview-photo">{media}</div>}
    <div className="overview-copy">
      <strong>{title}</strong>
      <div className="overview-sub">
        {status && <span>{status}</span>}{meta && <span>{meta}</span>}{date && <span>{date}</span>}
      </div>
      {note && <small>{note}</small>}
    </div>
    {amount && <div className="overview-sum">{amount}</div>}
    {actions}
  </div>
}


const historyLabels = {
  purchase_completed: 'Purchase completed',
  sale_completed: 'Sale completed',
  refund_completed: 'Refund completed',
}

function buildActivity(activity, recentActivity) {
  const entries = recentActivity.map(entry => ({
    id: entry.id, label: historyLabels[entry.activityType], title: entry.title,
    thumbnailUrl: entry.thumbnailUrl, when: entry.completedAt, href: '/orders/' + entry.orderId, icon: 'tick',
  }))
  for (const listing of activity.listings) {
    entries.push({
      id: 'listing-' + listing.id, label: 'Listing published', title: listing.title, thumbnailUrl: listing.listing_images?.[0]?.url,
      when: Date.parse(listing.published_at || listing.created_at), section: 'listings', icon: 'listings',
    })
  }
  for (const [key, section] of [['sent', 'buying'], ['received', 'selling'], ['purchases', 'buying'], ['sales', 'selling']]) {
    for (const offer of activity[key]) {
      const order = getOfferOrder(offer)
      const pending = offer.status === 'pending'
      const label = pending
        ? section === 'selling' ? 'Offer received' : isSellerCounterOffer(offer) ? 'Counteroffer received' : 'Offer sent'
        : getHubItemStatusBadge(offer, { orderStatusRole: section === 'buying' ? 'buyer' : 'seller', showPaymentStatus: true })?.label || 'Offer accepted'
      entries.push({
        id: offer.id, title: offer.listing?.title || 'Equipment', label, section, offer,
        when: Date.parse(order?.updated_at || offer.updated_at || offer.created_at),
        href: order?.id ? '/orders/' + order.id : null,
        tab: pending ? 'offers' : isAcceptedOfferAwaitingPayment(offer) ? 'awaiting_payment' : 'in_progress',
        icon: pending ? 'offers' : 'orders',
      })
    }
  }
  return entries.sort((a, b) => (b.when || 0) - (a.when || 0))
}

function Stamp({ when }) {
  const [now] = useState(Date.now)
  if (!when) return null
  const date = new Date(when)
  const mins = Math.floor((now - when) / 60000)
  const label = mins < 1 ? 'Just now' : mins < 60 ? mins + ' min ago' : mins < 1440
    ? Math.floor(mins / 60) + 'h ago' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return <time title={date.toLocaleString('en-GB')} dateTime={date.toISOString()}>{label}</time>
}

function ActivityRow({ item, onNavigate }) {
  const src = item.offer?.listing?.listing_images?.[0]?.url ?? item.thumbnailUrl
  return <OverviewRow
    media={src ? <HubItemThumbnail src={src} /> : <Icon icon={item.icon} />}
    tone={item.offer?.order?.fulfilment_status === 'disputed' ? 'danger' : undefined} status={item.label} title={item.title} date={item.when ? <Stamp when={item.when} /> : null}
    amount={item.offer && <ReceiptAmount label="Offer" value={formatPricePence(item.offer.amount_pence)} />}
    actions={<ReceiptAction to={item.href} label={item.href ? 'View order' : item.section === 'listings' ? 'My listings' : 'View offer'}
      onClick={() => onNavigate(item.section, item.tab, item.offer?.id)} />}
  />
}

function Attention({ needsAttention, activity, onNavigate }) {
  const [open, setOpen] = useState(false)
  const rows = needsAttention.flatMap(item => {
    const offers = item.id === 'offers-received' ? activity.received
      : item.id === 'counter-offers-received' ? activity.sent.filter(isSellerCounterOffer) : []
    return offers.length ? offers.map(offer => ({ ...item, offer })) : [item]
  })
  const priority = rows.filter(row => HUB_ATTENTION_DISPLAY[row.id]?.urgent)
  const remaining = rows.filter(row => !HUB_ATTENTION_DISPLAY[row.id]?.urgent)
  const visible = [...priority, ...(open ? remaining : remaining.slice(0, 2))]

  return (
    <div className="overview-priority"><Panel title="Needs your attention" action={remaining.length > 2 && <Expand open={open} toggle={setOpen} />}>
      {!rows.length && <p>You’re all caught up.</p>}
      {visible.map(({ id, offer, section, tab, label, count, offerId }) => {
        const display = HUB_ATTENTION_DISPLAY[id]
        const counter = id === 'counter-offers-received'
        const asking = offer?.listing?.price_pence
        const actionLabel = offer ? counter ? 'Respond' : 'Review offer' : display?.actionLabel || 'View'
        return (
          <OverviewRow key={offer?.id || id}
            media={offer && <HubItemThumbnail src={offer.listing?.listing_images?.[0]?.url} />}
            title={offer?.listing?.title || label}
            status={offer ? counter ? 'Counteroffer' : 'Offer received' : null}
            tone={display?.urgent ? 'danger' : 'wait'}
            meta={offer ? counter ? 'From the seller' : label : display?.description?.(count)}
            amount={offer && <ReceiptAmount label="Offer" value={formatPricePence(offer.amount_pence)}
              rows={asking != null && (offer.quantity ?? 1) === 1 ? [['Asking price', formatPricePence(asking)]] : []} />}
            actions={<ReceiptAction label={actionLabel} onClick={() => onNavigate(section, tab, offer?.id || offerId)} />}
          />
        )
      })}
    </Panel></div>
  )
}

export default function HubDesktop(props) {
  const { activity, recentActivity, onNavigate } = props
  const [open, setOpen] = useState(false)
  const entries = buildActivity(activity, recentActivity)
  return (
    <div className="hub-overview hub-stream">
      <div className="stream-main">
        <h2>My Hub</h2>
        <Attention {...props} />
        <div className="overview-history">
            <Panel title="Recent activity" action={entries.length > 5 && <Expand open={open} toggle={setOpen} />}>
              {!entries.length && <div><p>Offers, orders and listings will appear here.</p>
                <Link to="/browse">Browse equipment</Link> · <Link to="/listings/new">List an item</Link>
              </div>}
              {entries.slice(0, open ? entries.length : 5).map(item => <ActivityRow key={item.id} item={item} onNavigate={onNavigate} />)}
            </Panel>
        </div>
      </div>
    </div>
  )
}
