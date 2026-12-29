import { useSyncExternalStore } from 'react'

const mobile = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)')

function subscribe(onChange) {
  if (!mobile) return
  if (mobile.addEventListener) {
    mobile.addEventListener('change', onChange)
    return () => mobile.removeEventListener('change', onChange)
  }
  mobile.addListener(onChange)
  return () => mobile.removeListener(onChange)
}

export function useValuationPlaceholder(desktopText) {
  const isMobile = useSyncExternalStore(subscribe, () => Boolean(mobile?.matches), () => false)
  return isMobile ? 'Search' : desktopText
}
