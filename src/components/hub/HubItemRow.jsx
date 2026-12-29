import HubReceipt, { ReceiptAmount } from './HubReceipt'
import ReceiptIcon from './ReceiptIcon'
import { Link } from 'react-router-dom'
import { getHubStatusAccentClass } from '../../lib/hubItemStatus'
import ListingPhoto from '../ListingPhoto'
import './HubItemRow.css'

export function HubItemStatusBadge({ variant, label }) {
  return <span className={`hub-item-status hub-item-status--${variant}`}>{label}</span>
}

export function HubItemThumbnail({ src, href, alt = '' }) {
  const thumb = src ? (
    <ListingPhoto url={src} alt={alt} className="hub-item-row__thumb" />
  ) : (
    <div className="hub-item-row__thumb hub-item-row__thumb--empty" aria-hidden="true" />
  )

  if (src && href) {
    return (
      <Link to={href} className="hub-item-row__thumb-link">
        {thumb}
      </Link>
    )
  }

  return thumb
}

export function HubItemMetadata({ items = [] }) {
  const visible = items.filter(item => item?.text || item?.content)
  if (!visible.length) return null
  return visible.map((item, index) => <span key={item.type + index}>
    {index ? ' · ' : ''}{item.content ?? item.text}
  </span>)
}

export function HubItemRow({
  id,
  highlighted = false,
  statusAccent = null,
  media,
  title,
  status,
  metadata,
  date,
  hint,
  message,
  finance,
  price,
  priceNote,
  primaryActions,
  secondaryActions,
  iconActions,
  links,
  details,
  centerActions = false,
}) {
  const financeBlock = finance ?? price
  const hasActionStack = Boolean(primaryActions || secondaryActions || iconActions || links)
  const accentClass = getHubStatusAccentClass(statusAccent)

  return (
    <li
      id={id}
      className={`hub-item-row ${accentClass}${highlighted ? ' hub-item-row--highlighted' : ''}${
        centerActions ? ' hub-item-row--center-actions' : ''
      }${financeBlock ? ' hub-item-row--has-finance' : ''}${hasActionStack ? ' hub-item-row--has-actions' : ''}`}
    >
      <HubReceipt media={media} title={title} status={status} tone={statusAccent ?? status?.props?.variant}
        date={date} meta={metadata} note={hint || message ? <>{hint && <p>{hint}</p>}{message && <p>{message}</p>}</> : null}
        amount={financeBlock || priceNote ? <>{financeBlock}{priceNote && <p className="hub-item-row__price-note">{priceNote}</p>}</> : null}
        actions={hasActionStack && <>{primaryActions}{secondaryActions}{iconActions}{links}</>}
        details={details && <div className="hub-item-row__details">{details}</div>}
      />
    </li>
  )
}

export function HubItemTitle({ children, href }) {
  if (href) {
    return (
      <Link to={href} className="hub-item-row__title">
        {children}
      </Link>
    )
  }

  return <span className="hub-item-row__title">{children}</span>
}

export function HubItemPrice({ amount, label }) {
  return <ReceiptAmount label={label ?? 'Price'} value={amount} />
}

export function HubItemButton({
  children,
  onClick,
  disabled = false,
  variant = 'secondary',
  type = 'button',
  ariaExpanded,
}) {
  return (
    <button
      type={type}
      data-action={typeof children === 'string' ? children : undefined}
      className={`hub-item-row__btn hub-item-row__btn--${variant}`}
      disabled={disabled}
      onClick={onClick}
      aria-expanded={ariaExpanded}
    >
      {typeof children === 'string' && <ReceiptIcon label={children} />}
      {children}
    </button>
  )
}

export function HubItemLink({ to, children }) {
  return (
    <Link to={to} className="hub-item-row__link">
      {children}
    </Link>
  )
}

export function HubItemList({ children }) {
  return <ul className="hub-item-list">{children}</ul>
}
