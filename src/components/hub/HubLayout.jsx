import { useEffect, useRef, useState } from 'react'
import { HubSidebar } from './HubDesktop'
import './HubLayout.css'
import './HubSections.css'

const HUB_TABS_NUDGE_STORAGE_KEY = 'equipd-hub-tabs-scroll-nudge-v1'

function HubSectionTabs({ tabs, activeTab, onChange, tabBadges = {}, ariaLabel = 'Section filters' }) {
  const entries = Object.values(tabs)
  const scrollRef = useRef(null)
  const [hasOverflow, setHasOverflow] = useState(false)
  const [atScrollEnd, setAtScrollEnd] = useState(false)

  useEffect(() => {
    const element = scrollRef.current
    if (!element) return undefined

    const updateScrollState = () => {
      const overflow = element.scrollWidth > element.clientWidth + 1
      setHasOverflow(overflow)
      setAtScrollEnd(element.scrollLeft + element.clientWidth >= element.scrollWidth - 2)
    }

    updateScrollState()

    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(updateScrollState)
      : null

    resizeObserver?.observe(element)
    element.addEventListener('scroll', updateScrollState, { passive: true })
    window.addEventListener('resize', updateScrollState)

    return () => {
      resizeObserver?.disconnect()
      element.removeEventListener('scroll', updateScrollState)
      window.removeEventListener('resize', updateScrollState)
    }
  }, [entries.length, tabBadges])

  useEffect(() => {
    const element = scrollRef.current
    if (!element || !hasOverflow) return undefined
    if (localStorage.getItem(HUB_TABS_NUDGE_STORAGE_KEY)) return undefined

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) {
      localStorage.setItem(HUB_TABS_NUDGE_STORAGE_KEY, '1')
      return undefined
    }

    const isMobileTabs = window.matchMedia('(max-width: 900px)').matches
    if (!isMobileTabs) return undefined

    const startTimer = window.setTimeout(() => {
      const startScrollLeft = element.scrollLeft
      element.scrollTo({ left: startScrollLeft + 20, behavior: 'smooth' })

      window.setTimeout(() => {
        element.scrollTo({ left: startScrollLeft, behavior: 'smooth' })
        localStorage.setItem(HUB_TABS_NUDGE_STORAGE_KEY, '1')
      }, 420)
    }, 700)

    return () => window.clearTimeout(startTimer)
  }, [hasOverflow])

  const scrollClassName = [
    'hub-tabs-scroll',
    hasOverflow ? 'hub-tabs-scroll--overflow' : '',
    hasOverflow && !atScrollEnd ? 'hub-tabs-scroll--fade-right' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={scrollClassName}>
      <div className="hub-tabs" ref={scrollRef} role="tablist" aria-label={ariaLabel}>
        {entries.map((tab) => {
          const badge = tabBadges[tab.id] ?? 0

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`hub-tabs__tab${activeTab === tab.id ? ' hub-tabs__tab--active' : ''}`}
              onClick={() => onChange(tab.id)}
            >
              <span className="hub-tabs__tab-label">{tab.label}</span>
              {badge > 0 ? <span className="hub-tabs__badge">{badge}</span> : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function HubLayout({
  profile, counts, notifications, unreadCount,
  section,
  tab,
  onSectionChange,
  onTabChange,
  onBackToHub,
  sectionBadges = {},
  title,
  lead,
  sectionTitle,
  sectionLead,
  children,
}) {
  const showMobileBack = section !== 'summary'

  return (
    <section className={`hub-page hub-dashboard${section === 'summary' ? ' hub-dashboard--summary-view' : ' hub-dashboard--section'}`}>
      <header className="hub-dashboard__header">
        <div>
          <h2 className="hub-page__title">{title ?? 'Hub'}</h2>
          {lead ? <p className="hub-page__lead">{lead}</p> : null}
        </div>
      </header>

      {showMobileBack ? (
        <>
          <div className="hub-dashboard__mobile-back">
            <button
              type="button"
              className="hub-dashboard__back-button"
              onClick={onBackToHub}
            >
              <span className="hub-dashboard__back-icon" aria-hidden="true">
                ←
              </span>
              Back to My Hub
            </button>
          </div>
          {sectionTitle ? (
            <header className="hub-dashboard__section-header">
              <h3 className="hub-dashboard__section-title">{sectionTitle}</h3>
              {sectionLead ? (
                <p className="hub-dashboard__section-lead">{sectionLead}</p>
              ) : null}
            </header>
          ) : null}
        </>
      ) : null}

      <div className="hub-dashboard__body">
        <aside className="hub-dashboard__sidebar hub-stream">
          <HubSidebar
            section={section}
            profile={profile}
            counts={counts}
            notifications={notifications}
            unreadCount={unreadCount}
            sectionBadges={sectionBadges}
            onNavigate={onSectionChange}
          />
        </aside>

        <div className="hub-dashboard__main">
          {children}
        </div>
      </div>
    </section>
  )
}

export { HubLayout, HubSectionTabs }
