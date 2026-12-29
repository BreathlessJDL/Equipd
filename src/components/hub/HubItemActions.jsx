import { Link } from 'react-router-dom'
import ReceiptIcon from './ReceiptIcon'

export function HubItemNavActions({ children }) {
  if (!children) return null

  return <div className="hub-item-nav-actions">{children}</div>
}

/** @deprecated Use HubItemNavActions */
export const HubItemIconActions = HubItemNavActions

export function HubNavAction({ to, label, primary = false }) {
  if (!to || !label) return null

  return (
    <Link to={to} data-action={label} className={primary ? "hub-item-nav-action six-primary" : "hub-item-nav-action"} aria-label={label} title={label}>
      <ReceiptIcon name={label === 'Edit listing' ? 'edit' : undefined} label={label} />
      <span className="hub-item-nav-action__label">{label}</span>
    </Link>
  )
}

/** @deprecated Use HubNavAction */
export const HubIconAction = HubNavAction

export function HubItemReviewButton({ to, onClick, label = 'Leave review', disabled = false }) {
  const className = 'hub-item-row__btn hub-item-row__review-btn'

  if (onClick) {
    return (
      <button
        type="button"
        className={className} data-action={label}
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={onClick}
      >
        <ReceiptIcon label={label} />
        <span>{label}</span>
      </button>
    )
  }

  if (!to) return null

  return (
    <Link to={to} className={className} data-action={label} aria-label={label} title={label}>
      <ReceiptIcon label={label} />
      <span>{label}</span>
    </Link>
  )
}

export function HubItemReviewSubmitted({ label = 'Review submitted' }) {
  return (
    <span className="hub-item-row__btn hub-item-row__review-submitted" role="status">
      <ReceiptIcon name="star" />
      <span>{label}</span>
    </span>
  )
}

export function HubViewListingAction({ to }) {
  return <HubNavAction to={to} label="View listing" />
}

export function HubViewConversationAction({ to }) {
  return <HubNavAction to={to} label="Message" />
}

export function HubViewOrderAction({ to, primary = true }) {
  return <HubNavAction to={to} label="View order" primary={primary} />
}

export function HubEditListingAction({ to, label = 'Edit' }) {
  return <HubNavAction to={to} label={label} primary />
}

export function buildHubNavActions({ order, conversationUrl, listingUrl, includeViewOrder = false }) {
  const actions = []

  if (includeViewOrder && order?.id) {
    actions.push(<HubViewOrderAction key="order" to={`/orders/${order.id}`} />)
  }

  if (conversationUrl) {
    actions.push(<HubViewConversationAction key="conversation" to={conversationUrl} />)
  }

  if (listingUrl) {
    actions.push(<HubViewListingAction key="listing" to={listingUrl} />)
  }

  if (actions.length === 0) return null

  return <HubItemNavActions>{actions}</HubItemNavActions>
}
