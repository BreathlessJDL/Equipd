import { useState } from 'react'
import NotificationsList from './NotificationsList'
import './NotificationInbox.css'

export default function NotificationInbox({ notifications, markingAll, onClearAll, ...props }) {
  const [onlyUnread, filter] = useState(false)
  const unread = notifications.filter(n => !n.is_read)
  return <section className="noticeDemo">
    <h1>Notifications <span>{unread.length}</span></h1>
    <div className="noticeTools">
      <button aria-pressed={!onlyUnread} onClick={() => filter(false)}>All</button>
      <button aria-pressed={onlyUnread} onClick={() => filter(true)}>Unread</button>
      <button disabled={markingAll || !unread.length} onClick={onClearAll}>
        {markingAll ? 'Updating…' : 'Mark all as read'}
      </button>
    </div>
    <NotificationsList {...props} notifications={onlyUnread ? unread : notifications} />
  </section>
}
