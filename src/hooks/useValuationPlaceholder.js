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

export function useMobileValuationLayout() {
  return useSyncExternalStore(subscribe, () => Boolean(mobile?.matches), () => false)
}

export function useValuationPlaceholder(desktopText) {
  return useMobileValuationLayout() ? 'Search' : desktopText
}
