import { Link } from 'react-router-dom'
import ReceiptIcon from './ReceiptIcon'
import './HubReceipts.css'

const tones = {
  disputed: 'danger', refunded: 'danger', rejected: 'danger', cancelled: 'danger', withdrawn: 'danger',
  active: 'ok', accepted: 'ok', paid: 'ok', completed: 'ok', sold: 'ok',
  pending: 'wait', awaiting_payment: 'wait', awaiting_payout: 'wait', awaiting_collection: 'wait',
}

export function ReceiptDate({ value }) {
  if (!value) return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  return <time dateTime={date.toISOString()} title={date.toLocaleString('en-GB')}>
    {date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · {date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
  </time>
}

export function ReceiptAmount({ rows = [], label, value }) {
  return <dl className="six-lines">
    {rows.map(([key, amount]) => <div key={key}><dt>{key}</dt><dd>{amount}</dd></div>)}
    <div><dt>{label}</dt><dd>{value}</dd></div>
  </dl>
}

export default function HubReceipt({
  media, title, status, tone, date, meta, note, amount, actions, details,
}) {
  return (
    <div className="six-card" data-tone={tones[tone] || tone}>
      <div className="six-frame">
        <div className="six-main">
          <div className="six-identity">
            {media && <div className="six-photo">{media}</div>}
            <div className="six-info">
              {(status || date) && <div className="six-mini">
                {status && <span className="six-badge">{status}</span>}
                {date && <span className="six-meta"><ReceiptIcon name="clock" />{date}</span>}
              </div>}
              {title && <h3>{title}</h3>}
              {meta && <div className="six-meta">{meta}</div>}
              {note && <div className="six-note">{note}</div>}
            </div>
          </div>
          {actions && <div className="six-actions">{actions}</div>}
        </div>
        {amount && <div className="six-receipt">{amount}</div>}
      </div>
      {details}
    </div>
  )
}

export function ReceiptAction({ label, to, onClick }) {
  const props = { className: 'six-action six-primary six-open', 'data-action': label }
  const content = <><ReceiptIcon label={label} /><span>{label}</span></>
  return to ? <Link {...props} to={to}>{content}</Link>
    : <button {...props} type="button" onClick={onClick}>{content}</button>
}
