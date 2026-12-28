import { useEffect, useState } from 'react'
import { useUnreadMessageCount } from '../../hooks/useUnreadMessageCount'
import { fetchUnreadNotificationCount, NOTIFICATIONS_CHANGED_EVENT } from '../../lib/notifications'

function useNotificationCount(userId) {
  const [notifications, setNotifications] = useState(0)

  useEffect(() => {
    if (!userId) return
    let request = 0
    async function refresh() {
      const current = ++request
      const { count, error } = await fetchUnreadNotificationCount(userId)
      if (!error && current === request) setNotifications(count)
    }
    refresh()
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      request++
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [userId])

  return notifications
}

export function useHubIndicators(userId) {
  const { unreadCount } = useUnreadMessageCount()
  const notifications = useNotificationCount(userId)
  return { unreadCount, notifications }
}
