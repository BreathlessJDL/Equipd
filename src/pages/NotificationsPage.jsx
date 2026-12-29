import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import '../components/Notifications.css'
import NotificationInbox from '../components/NotificationInbox'
import { notificationPhotos } from '../lib/notificationPhotos'
import { supabase } from '../lib/supabase'
import { getListingImagePublicUrl } from '../lib/listingImages'
import { useAuth } from '../hooks/useAuth'
import { usePageTitle } from '../hooks/usePageTitle'
import {
  confirmClearAllNotifications,
  fetchNotifications,
  getNotificationErrorMessage,
  getNotificationNavigationPath,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATIONS_CHANGED_EVENT,
} from '../lib/notifications'

function NotificationsPage() {
  usePageTitle('Notifications')
  const navigate = useNavigate()
  const { user } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [markingAll, setMarkingAll] = useState(false)
  const [openingId, setOpeningId] = useState(null)

  useEffect(() => {
    if (!user?.id) return undefined

    function handleNotificationsChanged(event) {
      if (event.detail?.scope !== 'all') return

      setNotifications((current) =>
        current.map((notification) => ({ ...notification, is_read: true })),
      )
    }

    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleNotificationsChanged)
    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, handleNotificationsChanged)
    }
  }, [user?.id])

  useEffect(() => {
    if (!user?.id) return undefined

    let active = true

    async function loadNotifications() {
      setLoading(true)
      setError('')

      const { data, error: notificationsError } = await fetchNotifications(user.id)

      if (!active) return

      if (notificationsError) {
        setError(getNotificationErrorMessage(notificationsError))
        setNotifications([])
        setLoading(false)
        return
      }

      setNotifications(data ?? [])
      setLoading(false)
      const photos = await notificationPhotos(data ?? [], supabase, getListingImagePublicUrl)
      if (active && photos.size) {
        setNotifications(current => current.map(n => ({ ...n, thumbnailUrl: photos.get(n.id) })))
      }
    }

    loadNotifications()

    return () => {
      active = false
    }
  }, [user?.id])

  async function handleClearAll() {
    if (!user?.id || notifications.every((notification) => notification.is_read)) return
    if (!confirmClearAllNotifications()) return

    setMarkingAll(true)
    setError('')

    const { error: markError } = await markAllNotificationsRead()

    setMarkingAll(false)

    if (markError) {
      setError(getNotificationErrorMessage(markError))
      return
    }

    setNotifications((current) =>
      current.map((notification) => ({ ...notification, is_read: true })),
    )
  }

  async function handleOpenNotification(notification) {
    if (openingId) return

    setOpeningId(notification.id)
    setError('')

    if (!notification.is_read) {
      const { error: markError } = await markNotificationRead(notification.id)

      if (markError) {
        setOpeningId(null)
        setError(getNotificationErrorMessage(markError))
        return
      }

      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id ? { ...item, is_read: true } : item,
        ),
      )
    }

    setOpeningId(null)

    const destination = getNotificationNavigationPath(notification)

    if (destination) {
      navigate(destination)
    }
  }

  return <NotificationInbox notifications={notifications} loading={loading} error={error}
    openingId={openingId} onOpenNotification={handleOpenNotification}
    markingAll={markingAll} onClearAll={handleClearAll} />
}

export default NotificationsPage
