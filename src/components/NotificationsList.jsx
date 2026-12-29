import { formatNotificationTimestamp } from '../lib/notifications'
import { formatNotificationRelativeTime, groupNotificationsByDate } from '../lib/notificationPresentation'

function NotificationFeedCard({ notification, openingId, onOpenNotification }) {
  return <li>
    <button type="button" className="note" data-new={!notification.is_read}
      disabled={openingId === notification.id} onClick={() => onOpenNotification(notification)}>
      {notification.thumbnailUrl && <img key={notification.thumbnailUrl} className="noticeArt"
        alt="" loading="lazy" src={notification.thumbnailUrl} onError={event => { event.currentTarget.hidden = true }} />}
      <span className="noticeText">
        <strong>{notification.title}</strong>
        <small>{notification.body}</small>
      </span>
      <time dateTime={notification.created_at}>{formatNotificationRelativeTime(notification.created_at)}</time>
    </button>
  </li>
}

function NotificationsFeedEmptyState() {
  return <p>You&apos;re all caught up.</p>
}

function NotificationsCompactList({
  notifications,
  openingId,
  onOpenNotification,
}) {
  return (
    <ul className="notifications-list notifications-list--compact">
      {notifications.map((notification) => (
        <li key={notification.id} className="notifications-list__item">
          <button
            type="button"
            className={`notifications-list__button${
              notification.is_read ? '' : ' notifications-list__button--unread'
            }`}
            disabled={openingId === notification.id}
            onClick={() => onOpenNotification(notification)}
          >
            <span className="notifications-list__item-header">
              <span className="notifications-list__item-title">{notification.title}</span>
              {!notification.is_read ? (
                <span className="notifications-list__unread-dot" aria-hidden="true" />
              ) : null}
            </span>
            <span className="notifications-list__item-body">{notification.body}</span>
            <time className="notifications-list__item-time" dateTime={notification.created_at}>
              {formatNotificationTimestamp(notification.created_at)}
            </time>
          </button>
        </li>
      ))}
    </ul>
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
