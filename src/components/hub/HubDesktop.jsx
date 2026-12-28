import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { UNREAD_MESSAGES_CHANGED_EVENT } from '../../hooks/useUnreadMessageCount'
import { HUB_ATTENTION_DISPLAY } from '../../lib/hubNeedsAttention'
import { getHubItemStatusBadge } from '../../lib/hubItemStatus'
import { formatPricePence } from '../../lib/listings'
import { fetchMyConversations } from '../../lib/messages'
import { isSellerCounterOffer } from '../../lib/offers'
import { getOfferOrder } from '../../lib/orders'
import { isAcceptedOfferAwaitingPayment } from '../../lib/payments'
import { getProfileDisplayName } from '../../lib/profiles'
import ConversationListItem from '../messages/ConversationListItem'
import UserAvatar from '../UserAvatar'
import Icon from './HubOverviewIcon'
import { HubItemThumbnail } from './HubItemRow'
import { HUB_TRANSACTION_ACTION_CARDS } from './HubSummaryShared'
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

function Messages({ userId, unreadCount }) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    let request = 0
    async function load() {
      const current = ++request
      try {
        const response = await fetchMyConversations(userId, { limit: 3 })
        if (current === request) setResult(response)
      } catch (error) {
        if (current === request) setResult({ error })
      }
    }
    load()
    window.addEventListener(UNREAD_MESSAGES_CHANGED_EVENT, load)
    window.addEventListener('focus', load)
    return () => {
      request++
      window.removeEventListener(UNREAD_MESSAGES_CHANGED_EVENT, load)
      window.removeEventListener('focus', load)
    }
  }, [userId])

  return (
    <Panel title="Messages" count={unreadCount} action={<Link to="/messages">Inbox <Icon icon="chevron" /></Link>}>
      {result?.data?.length ? (
        <ul>
          {result.data.map(thread => <ConversationListItem key={thread.id} conversation={thread} userId={userId} />)}
        </ul>
      ) : <p>{!result ? 'Loading messages…' : result.error ? 'Could not load previews. Open your inbox to try again.' : 'Your latest conversations will appear here.'}</p>}
    </Panel>
  )
}

const historyLabels = {
  purchase_completed: 'Purchase completed',
  sale_completed: 'Sale completed',
  refund_completed: 'Refund completed',
}

function buildActivity(activity, recentActivity) {
  const entries = recentActivity.map(entry => ({
    id: entry.id, label: historyLabels[entry.activityType], title: entry.title,
    when: entry.completedAt, href: '/orders/' + entry.orderId, icon: 'tick',
  }))
  for (const listing of activity.listings) {
    entries.push({
      id: 'listing-' + listing.id, label: 'Listing published', title: listing.title,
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
  if (!when) return null
  const date = new Date(when)
  const mins = Math.floor((Date.now() - when) / 60000)
  const label = mins < 1 ? 'Just now' : mins < 60 ? mins + ' min ago' : mins < 1440
    ? Math.floor(mins / 60) + 'h ago' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return <time title={date.toLocaleString('en-GB')} dateTime={date.toISOString()}>{label}</time>
}

function ActivityRow({ item, buying, onNavigate }) {
  const content = (
    <>
      {buying ? <HubItemThumbnail src={item.offer.listing?.listing_images?.[0]?.url} />
        : <span className="stream-symbol"><Icon icon={item.icon} /></span>}
      <span className="stream-text">
        {buying ? item.title : item.label}
        <small>{buying ? item.label + ' · ' + formatPricePence(item.offer.amount_pence) : item.title}</small>
      </span>
      {buying ? <Icon icon="chevron" /> : <Stamp when={item.when} />}
    </>
  )
  return item.href ? <Link className="stream-row" to={item.href}>{content}</Link> : (
    <button type="button" className="stream-row" onClick={() => onNavigate(item.section, item.tab, item.offer?.id)}>
      {content}
    </button>
  )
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
    <Panel title="Needs your attention" action={remaining.length > 2 && <Expand open={open} toggle={setOpen} />}>
      {!rows.length && <p>All caught up. Nothing needs your attention right now.</p>}
      {visible.map(({ id, offer, section, tab, label, count, offerId }) => {
        const display = HUB_ATTENTION_DISPLAY[id]
        const counter = id === 'counter-offers-received'
        const asking = offer?.listing?.price_pence
        const comparison = asking != null && (offer.quantity ?? 1) === 1 ? ' · ' + formatPricePence(asking) + ' asking' : ''
        return (
          <button type="button" key={offer?.id || id} className="stream-row stream-task"
            onClick={() => onNavigate(section, tab, offer?.id || offerId)}>
            {offer && <HubItemThumbnail src={offer.listing?.listing_images?.[0]?.url} />}
            <span className="stream-text">
              {offer && <span className="stream-tag">{counter ? 'Counteroffer' : 'Offer received'}</span>}
              {offer?.listing?.title || label}
              <small>{offer ? formatPricePence(offer.amount_pence) + (counter ? ' from the seller' : ' offered' + comparison)
                : display?.description?.(count)}</small>
            </span>
            <span className="stream-review">{offer ? counter ? 'Respond' : 'Review offer' : display?.actionLabel || 'View'}</span>
          </button>
        )
      })}
    </Panel>
  )
}

export default function HubDesktop(props) {
  const { activity, recentActivity, onNavigate, counts } = props
  const [open, setOpen] = useState(false)
  const entries = buildActivity(activity, recentActivity)
  const buying = entries.filter(item => item.section === 'buying').slice(0, 2)
  return (
    <div className="hub-overview hub-stream">
      <div className="stream-main">
        <header><h2>My Hub</h2><Link to="/settings"><Icon icon="settings" />Account settings</Link></header>
        <div className="stream-columns">
          <div>
            <Panel title="Recent activity" action={entries.length > 5 && <Expand open={open} toggle={setOpen} />}>
              {!entries.length && <p>Offers, orders and listings will appear here.</p>}
              {entries.slice(0, open ? entries.length : 5).map(item => <ActivityRow key={item.id} item={item} onNavigate={onNavigate} />)}
            </Panel>
            <Panel title="Buying" action={<button type="button" onClick={() => onNavigate('buying')}>View all <Icon icon="chevron" /></button>}>
              {buying.map(item => <ActivityRow key={item.id} buying item={item} onNavigate={onNavigate} />)}
              {!buying.length && <p>No active purchases or offers. <Link to="/browse">Browse equipment</Link></p>}
            </Panel>
          </div>
          <div>
            <Attention {...props} />
            <Messages userId={props.userId} unreadCount={props.unreadCount} />
            <div className="stream-orders">
              {HUB_TRANSACTION_ACTION_CARDS.map(card => (
                <button key={card.key} type="button" onClick={() => onNavigate(card.section, card.tab, undefined, card.subTab)}>
                  {card.label} <Badge count={counts[card.countKey]} /><Icon icon="chevron" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
