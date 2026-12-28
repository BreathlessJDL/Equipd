import { useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { getProfileDisplayName } from '../../lib/profiles'
import { HUB_SECTIONS } from '../../lib/hubNavigation'
import UserAvatar from '../UserAvatar'
import { HubAttention, HubRecentActivity } from './HubMobileSummary'
import { HUB_TRANSACTION_ACTION_CARDS } from './HubSummaryShared'
import Icon from './HubOverviewIcon'
import './HubOverview.css'
import HubDesktop from './HubDesktop'

const wideScreen = typeof window !== 'undefined' && window.matchMedia('(min-width: 901px)')
function subscribeWidth(onChange) {
  wideScreen.addEventListener('change', onChange)
  return () => wideScreen.removeEventListener('change', onChange)
}

function HubCard({ icon, title, note, count, to, onClick, quick = false }) {
  const content = (
    <>
      <Icon icon={icon} />
      <span>{title}{note && <small>{note}</small>}</span>
      {count > 0 && <b>{count}</b>}
      {!quick && <Icon icon="chevron" />}
    </>
  )
  const className = quick ? 'hub-overview__quick' : 'hub-overview__row'
  return to ? (
    <Link className={className} to={to}>{content}</Link>
  ) : (
    <button className={className} type="button" onClick={onClick}>{content}</button>
  )
}

function QuickActions({ notifications, unreadCount, offers, onNavigate }) {
  return (
    <nav aria-label="Quick actions" className="hub-overview__quick-actions">
      <HubCard quick icon="offers" title="My offers" count={offers} onClick={() => onNavigate('offers')} />
      <HubCard quick icon="notification" title="Notifications" count={notifications} to="/notifications" />
      <HubCard quick icon="message" title="Messages" count={unreadCount} to="/messages" />
    </nav>
  )
}

export default function HubOverview({ notifications, unreadCount, profile, userId, activity, counts, needsAttention, recentActivity = [], sectionBadges = {}, onNavigate }) {
  const desktop = useSyncExternalStore(subscribeWidth, () => wideScreen.matches, () => false)
  if (desktop) {
    return (
      <HubDesktop key={userId} userId={userId} activity={activity}
        counts={counts} needsAttention={needsAttention} recentActivity={recentActivity}
        sectionBadges={sectionBadges} onNavigate={onNavigate}
        unreadCount={unreadCount} />
    )
  }

  function sectionLink(section, note, count = sectionBadges[section]) {
    return (
      <HubCard icon={section} title={HUB_SECTIONS[section].label} note={note}
        count={count} onClick={() => onNavigate(section)} />
    )
  }

  return (
    <div className="hub-overview">
      <div className="hub-overview__header">
        <Link to="/profile" className="hub-overview__member">
          <UserAvatar profile={profile} className="hub-overview__avatar" />
          <span>{getProfileDisplayName(profile)}<small>{profile?.location && profile.location + ' · '}View profile</small></span>
          <Icon icon="chevron" />
        </Link>
        <QuickActions notifications={notifications} unreadCount={unreadCount} offers={sectionBadges.offers} onNavigate={onNavigate} />
      </div>
      {needsAttention.length > 0 && <HubAttention needsAttention={needsAttention} onNavigate={onNavigate} />}
      <div className="hub-overview__columns">
        <div className="hub-overview__column">
          <section className="hub-mobile-marketplace hub-overview__group" aria-label="Shopping">
            <h3>Shopping</h3>
            {sectionLink('saved', 'Equipment you’ve kept an eye on', counts.savedListings)}
            {sectionLink('buying', 'Offers made and purchases in progress')}
            {sectionLink('orders', 'Track purchases, sales and handovers')}
            {sectionLink('wanted', 'Tell sellers what you’re looking for')}
          </section>
          <section className="hub-overview__group">
            <h3>Selling</h3>
            <HubCard icon="add" title="List equipment" note="Add photos, details and a price" to="/listings/new" />
            {sectionLink('listings', 'Manage your equipment for sale', counts.activeListings)}
            {sectionLink('selling', 'Incoming offers and active sales')}
          </section>
        </div>
        <div className="hub-overview__column">
          <section className="hub-overview__group">
            <h3>Active orders</h3>
            {HUB_TRANSACTION_ACTION_CARDS.map(card => (
              <HubCard key={card.key} icon={card.key === 'orders-in-progress' ? 'orders' : 'selling'}
                title={card.label} note={card.getSubtitle(counts[card.countKey])}
                onClick={() => onNavigate(card.section, card.tab, undefined, card.subTab)} />
            ))}
          </section>
          <section className="hub-overview__group">
            <h3>Shortcuts</h3>
            <HubCard icon="trend" title="Equipment Values" note="Find out what your equipment is worth" to="/valuation" />
            {sectionLink('reviews', 'Feedback from completed orders')}
          </section>
          <section className="hub-overview__group hub-overview__account">
            <h3>Account</h3>
            <HubCard icon="profile" title="Profile" to="/profile" />
            <HubCard icon="settings" title="Settings" to={HUB_SECTIONS.settings.href} />
            <HubCard icon="help" title="Help Centre" to="/help" />
            <HubCard icon="support" title="Contact Support" to="/support" />
          </section>
        </div>
      </div>
      {recentActivity.length > 0 && <HubRecentActivity recentActivity={recentActivity} onNavigate={onNavigate} />}
    </div>
  )
}
