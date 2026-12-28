import { useEffect } from 'react'
import { WantedSearchIcon } from './WantedRequestIcons'
import { useWantedRequest } from './useWantedRequest'
import { trackWantedRequestCtaViewed } from '../../lib/wantedRequestAnalytics'
import { WANTED_REQUEST_SOURCES } from '../../lib/wantedRequestConstants'
import './HomepageWantedRequestFloatingTrigger.css'

function HomepageWantedRequestFloatingTrigger() {
  const { openWantedRequest, isWantedRequestOpen } = useWantedRequest()

  useEffect(() => {
    trackWantedRequestCtaViewed({ source: WANTED_REQUEST_SOURCES.HOMEPAGE, surface: 'inline' })
  }, [])

  // Keep the trigger mounted for focus restoration when the dialog closes.
  return (
    <div className="home-wanted-float" inert={isWantedRequestOpen || undefined}>
      <button
        type="button"
        className="home-wanted-float__button"
        aria-label="Create a wanted equipment request"
        onClick={(event) =>
          openWantedRequest({
            source: WANTED_REQUEST_SOURCES.HOMEPAGE,
            preferredEntryMode: 'catalogue',
            triggerElement: event.currentTarget,
          })
        }
      >
        <span className="home-wanted-float__icon" aria-hidden="true">
          <WantedSearchIcon />
        </span>
        <span className="home-wanted-float__label home-wanted-float__label--desktop">
          Can&apos;t find what you need?
        </span>
        <span className="home-wanted-float__label home-wanted-float__label--mobile">
          Can&apos;t find it?
        </span>
      </button>
    </div>
  )
}

export default HomepageWantedRequestFloatingTrigger
