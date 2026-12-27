import { trackEvent } from './analytics'
import { WANTED_REQUEST_ANALYTICS_EVENTS } from './wantedRequestConstants'

/**
 * @param {string} eventName
 * @param {Record<string, unknown>} [params]
 */
export function trackWantedRequestEvent(eventName, params = {}) {
  // GA4 interprets "source" as campaign attribution. This is an internal placement.
  const { source, ...details } = params
  // Free text belongs only in the dedicated, filtered search event.
  delete details.search_term
  return trackEvent(eventName, {
    ...details,
    wanted_placement: source,
    feature: 'wanted_request',
  })
}

export function trackWantedRequestCtaViewed(params) {
  return trackWantedRequestEvent(WANTED_REQUEST_ANALYTICS_EVENTS.CTA_VIEWED, params)
}

export function trackWantedRequestCtaClicked(params) {
  return trackWantedRequestEvent(WANTED_REQUEST_ANALYTICS_EVENTS.CTA_CLICKED, params)
}

export function trackWantedRequestModalOpened(params) {
  return trackWantedRequestEvent(WANTED_REQUEST_ANALYTICS_EVENTS.MODAL_OPENED, params)
}

export function trackWantedRequestValidationFailed(params) {
  return trackWantedRequestEvent(WANTED_REQUEST_ANALYTICS_EVENTS.FORM_VALIDATION_FAILED, params)
}

export function trackWantedRequestUiCompleted(params) {
  return trackWantedRequestEvent(WANTED_REQUEST_ANALYTICS_EVENTS.UI_COMPLETED, params)
}
