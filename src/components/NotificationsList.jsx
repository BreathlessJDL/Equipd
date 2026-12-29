import './NotificationInbox.css'
import { useState } from 'react'
import { groupNotificationsByDate } from '../lib/notificationPresentation'

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' })

function NotificationPhoto({ url }) {
  const [failed, setFailed] = useState(false)
  if (!url || failed) return <span className="noticeArt noticeMissing">No photo</span>
  return <img className="noticeArt" alt="" loading="lazy" src={url} onError={() => setFailed(true)} />
}

function NotificationFeedCard({ notification, openingId, onOpenNotification }) {
  const date = new Date(notification.created_at)
  return <li>
    <button type="button" className="note" data-new={!notification.is_read}
      disabled={openingId === notification.id} onClick={() => onOpenNotification(notification)}>
      <NotificationPhoto key={notification.thumbnailUrl} url={notification.thumbnailUrl} />
      <span className="noticeText">
        <strong>{notification.title}</strong>
        <small>{notification.body}</small>
      </span>
      {Number.isFinite(date.getTime()) && <time dateTime={date.toISOString()}>
        <span>{day.format(date)}</span>{' '}<span>{clock.format(date)}</span>
      </time>}
    </button>
  </li>
}

function NotificationsFeedEmptyState() {
  return <p>You&apos;re all caught up.</p>
}

function NotificationsCompactList({ notifications, openingId, onOpenNotification }) {
  return (
    <div className="noticeDemo noticeCompact">
      <ul className="noticeList">
        {notifications.map(notification => (
          <NotificationFeedCard key={notification.id} notification={notification}
            openingId={openingId} onOpenNotification={onOpenNotification} />
        ))}
      </ul>
    </div>
  )
}

function NotificationsFeed({ notifications, openingId, onOpenNotification }) {
  const dates = groupNotificationsByDate(notifications)
  const groups = dates.filter(group => group.key === 'today')
  const earlier = dates.filter(group => group.key !== 'today').flatMap(group => group.notifications)
  if (earlier.length) groups.push({ key: 'earlier', label: 'Earlier', notifications: earlier })

  return (
    <div className="notifications-feed">
      {groups.map((group) => (
        <section key={group.key} className="notifications-feed__group" aria-label={group.label}>
          <h3 className="noticeTitle">{group.label}</h3>
          <ul className="noticeList">
            {group.notifications.map((notification) => (
              <NotificationFeedCard
                key={notification.id}
                notification={notification}
                openingId={openingId}
                onOpenNotification={onOpenNotification}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function NotificationsList({
  notifications,
  loading,
  error,
  openingId,
  onOpenNotification,
  emptyMessage = 'No notifications yet.',
  compact = false,
}) {
  if (loading) {
    return (
      <p className="notifications-list__message notifications-list__message--empty">
        Loading…
      </p>
    )
  }

  if (error) {
    return (
      <p className="notifications-list__message notifications-list__message--error" role="alert">
        {error}
      </p>
    )
  }

  if (notifications.length === 0) {
    if (compact) {
      return (
        <p className="notifications-list__message notifications-list__message--empty">
          {emptyMessage}
        </p>
      )
    }

    return <NotificationsFeedEmptyState />
  }

  if (compact) {
    return (
      <NotificationsCompactList
        notifications={notifications}
        openingId={openingId}
        onOpenNotification={onOpenNotification}
      />
    )
  }

  return (
    <NotificationsFeed
      notifications={notifications}
      openingId={openingId}
      onOpenNotification={onOpenNotification}
    />
  )
}

export default NotificationsList
