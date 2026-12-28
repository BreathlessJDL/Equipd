import { useNavigate } from 'react-router-dom'
import EquipdTypeIcon from '../icons/EquipdTypeIcon'
import '../icons/EquipdTypeIcon.css'
import { ArrowRightIcon } from '../icons/NavIcons'
import '../icons/NavIcons.css'
import { HUB_ORDERS_SUB_TABS, HUB_ORDERS_TABS } from '../../lib/hubNavigation'
import {
  EQUIPD_ICON_VARIANT,
  HUB_ATTENTION_ICON_VARIANT,
} from '../../lib/equipdIconVariants'
import { HubItemThumbnail } from './HubItemRow'
import {
  HUB_ATTENTION_DISPLAY,
  HubAttentionChevron,
  getHubAttentionTone,
} from './HubSummaryShared'
import './HubMobileSummary.css'

const RECENT_ACTIVITY_LIMIT = 4

function HubMobileActivityRow({ entry }) {
  const navigate = useNavigate()

  return (
    <li>
      <button
        type="button"
        className="hub-mobile-activity__row"
        onClick={() => navigate(`/orders/${entry.orderId}`)}
      >
        <HubItemThumbnail src={entry.thumbnailUrl} alt="" />
        <span className="hub-mobile-activity__content">
          <span className="hub-mobile-activity__title">{entry.title}</span>
          <span className="hub-mobile-activity__secondary">{entry.secondaryText}</span>
        </span>
        <span className="hub-mobile-activity__chevron" aria-hidden="true">
          <ArrowRightIcon />
        </span>
      </button>
    </li>
  )
}

export function HubAttention({ needsAttention, onNavigate }) {
  return (
    <section
      className="hub-mobile-attention"
      aria-labelledby="hub-mobile-attention-title"
    >
      <header className="hub-mobile-attention__header">
        <h2 id="hub-mobile-attention-title" className="hub-mobile-attention__title">
          Needs your attention
        </h2>
        <p className="hub-mobile-attention__subtitle">Your next steps on Equipd</p>
      </header>
      <ul className="hub-mobile-attention__list">
        {needsAttention.map((item) => {
          const display = HUB_ATTENTION_DISPLAY[item.id] ?? {}
          const description =
            typeof display.description === 'function'
              ? display.description(item.count)
              : item.label
          const title = display.compactTitle || item.label
          const tone = getHubAttentionTone(display)
          const iconVariant =
            HUB_ATTENTION_ICON_VARIANT[item.id] ?? EQUIPD_ICON_VARIANT.SUPPORT_DISPUTE

          return (
            <li key={item.id}>
              <button
                type="button"
                className={`hub-mobile-attention__row hub-mobile-attention__row--${tone}`}
                onClick={() => onNavigate(item.section, item.tab, item.offerId)}
              >
                <EquipdTypeIcon
                  variant={iconVariant}
                  className="hub-mobile-attention__icon"
                />
                <span className="hub-mobile-attention__body">
                  <span className="hub-mobile-attention__title-row">
                    <span className="hub-mobile-attention__label">{title}</span>
                    {item.count > 0 ? (
                      <span className="hub-mobile-attention__count">{item.count}</span>
                    ) : null}
                  </span>
                  <span className="hub-mobile-attention__description">{description}</span>
                </span>
                <span className="hub-overview__action">{display.actionLabel ?? 'View'}</span>
                <HubAttentionChevron />
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function HubRecentActivity({ recentActivity, onNavigate }) {
  const visibleActivity = recentActivity.slice(0, RECENT_ACTIVITY_LIMIT)
  return (
    <section className="hub-mobile-activity" aria-labelledby="hub-mobile-activity-title">
      <div className="hub-mobile-activity__header">
        <h2 id="hub-mobile-activity-title" className="hub-mobile-summary__section-title hub-mobile-summary__section-title--secondary">
          Recent activity
        </h2>
        <button
          type="button"
          className="hub-mobile-activity__view-all"
          onClick={() =>
            onNavigate(
              'orders',
              HUB_ORDERS_TABS.purchases.id,
              undefined,
              HUB_ORDERS_SUB_TABS.completed.id,
            )
          }
        >
          View all
        </button>
      </div>
      <ul className="hub-mobile-activity__list">
        {visibleActivity.map((entry) => (
          <HubMobileActivityRow key={entry.id} entry={entry} />
        ))}
      </ul>
    </section>
  )
}
