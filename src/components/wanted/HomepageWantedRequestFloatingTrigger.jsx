import { useEffect, useRef } from 'react'
import { WantedSearchIcon } from './WantedRequestIcons'
import { useWantedRequest } from './useWantedRequest'
import { trackWantedRequestCtaViewed } from '../../lib/wantedRequestAnalytics'
import { WANTED_REQUEST_SOURCES } from '../../lib/wantedRequestConstants'
import './HomepageWantedRequestFloatingTrigger.css'


/**
 * Compact homepage-only floating prompt for wanted requests.
 * Not used on other routes — those have context-specific CTAs.
 */
function HomepageWantedRequestFloatingTrigger() {
  const shortcut = useRef(null)
  useEffect(() => {
    const node = shortcut.current
    let frame
    function checkOverlap() {
      const rect = node.getBoundingClientRect()
      if (!rect.width) return
      // Check the resting position even when the shortcut has already moved.
      const offset = Number(node.dataset.lift || 0)
      const top = rect.top + offset
      const bottom = rect.bottom + offset
      let lift = 0
      for (const y of [top + 1, bottom - 1]) {
        const meta = document.elementsFromPoint(rect.left + 8, y)
          .map(el => el.closest('.listing-card__body')).find(Boolean)
        if (meta) lift = Math.max(lift, Math.ceil(bottom - meta.getBoundingClientRect().top + 8))
      }
      node.dataset.lift = String(lift)
      node.style.transform = 'translateY(-' + lift + 'px)'
    }
    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(checkOverlap)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(document.body)
    observer.observe(node)
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
    }
  }, [])
  const { openWantedRequest, isWantedRequestOpen } = useWantedRequest()

  useEffect(() => {
    trackWantedRequestCtaViewed({ source: WANTED_REQUEST_SOURCES.HOMEPAGE, surface: 'floating' })
  }, [])


  return (
    <div ref={shortcut} className="home-wanted-float home-wanted-float--collapsed" inert={isWantedRequestOpen || undefined}>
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
      </button>
    </div>
  )
}

export default HomepageWantedRequestFloatingTrigger
