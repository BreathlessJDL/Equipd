import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { applyConsentedAnalytics, isGoogleAnalyticsReady, shouldSendAnalytics, suspendAnalytics } from '../lib/analytics'
import { clearCheckoutTracking } from '../lib/buyerConversionAnalytics'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import {
  getAcceptAllCategoryPreferences,
  getDefaultCategoryPreferences,
  getRejectNonEssentialCategoryPreferences,
  hasRecordedCookieConsent,
  readStoredCookieConsent,
  writeStoredCookieConsent,
} from '../lib/cookieConsent'

const CookieConsentContext = createContext(null)

export function CookieConsentProvider({ children }) {
  const [consent, setConsent] = useState(() => readStoredCookieConsent())
  const [bannerVisible, setBannerVisible] = useState(() => !hasRecordedCookieConsent())
  const [settingsOpen, setSettingsOpen] = useState(false)

  const { user, loading } = useAuth()
  const [readyFor, setReadyFor] = useState(null)
  const identity = user?.id ?? 'guest'
  const analyticsReady = !loading && readyFor === identity && Boolean(consent?.categories?.analytics)

  useEffect(() => {
    let active = true
    async function syncAnalytics() {
      if (!consent?.categories?.analytics) {
        clearCheckoutTracking()
        applyConsentedAnalytics(null)
        setReadyFor(null)
        return
      }
      if (loading || !shouldSendAnalytics()) return
      if (user?.id) {
        // Read only the flags. Do not create profiles or send account data to GA.
        const { data, error } = await supabase.from('profiles')
          .select('is_admin,is_official_equipd').eq('id', user.id).maybeSingle()
        if (!active) return
        if (error || !data || data.is_admin || data.is_official_equipd) {
          setReadyFor(null)
          return
        }
      }
      applyConsentedAnalytics(consent)
      setReadyFor(isGoogleAnalyticsReady() ? identity : null)
    }
    syncAnalytics().catch(() => {
      if (active) setReadyFor(null)
    })
    return () => {
      active = false
      suspendAnalytics()
    }
  }, [consent, identity, loading, user?.id])

  const persistConsent = useCallback((categories) => {
    const record = writeStoredCookieConsent(categories)
    if (!record?.categories?.analytics) {
      clearCheckoutTracking()
      applyConsentedAnalytics(null)
    }
    setConsent(record)
    setBannerVisible(false)
    return record
  }, [])

  const acceptAll = useCallback(() => {
    persistConsent(getAcceptAllCategoryPreferences())
    setSettingsOpen(false)
  }, [persistConsent])

  const rejectNonEssential = useCallback(() => {
    persistConsent(getRejectNonEssentialCategoryPreferences())
    setSettingsOpen(false)
  }, [persistConsent])

  const savePreferences = useCallback(
    (categories) => {
      persistConsent(categories)
      setSettingsOpen(false)
    },
    [persistConsent],
  )

  const openCookieSettings = useCallback(() => {
    setSettingsOpen(true)
  }, [])

  const closeCookieSettings = useCallback(() => {
    setSettingsOpen(false)
  }, [])

  const value = useMemo(
    () => ({
      consent,
      analyticsReady,
      bannerVisible,
      settingsOpen,
      categoryPreferences: consent?.categories ?? getDefaultCategoryPreferences(),
      acceptAll,
      rejectNonEssential,
      savePreferences,
      openCookieSettings,
      closeCookieSettings,
    }),
    [
      acceptAll,
      analyticsReady,
      bannerVisible,
      closeCookieSettings,
      consent,
      openCookieSettings,
      rejectNonEssential,
      savePreferences,
      settingsOpen,
    ],
  )

  return (
    <CookieConsentContext.Provider value={value}>{children}</CookieConsentContext.Provider>
  )
}

export function useCookieConsent() {
  const context = useContext(CookieConsentContext)

  if (!context) {
    throw new Error('useCookieConsent must be used within CookieConsentProvider')
  }

  return context
}
