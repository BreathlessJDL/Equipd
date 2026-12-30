import { useLayoutEffect, useRef } from 'react'

const isMobile = () => window.matchMedia('(max-width: 767px)').matches

export default function useListingPosition(step, images) {
  const photo = useRef(null)
  const edit = useRef(null)
  const photoKey = images.join('|')

  function rememberPhoto(event) {
    if (!isMobile()) return
    if (event.target.closest('dialog') || event.target.type === 'file') return
    const button = event.target.closest('.lens-views button, .lens-tip, .lens-pick button, .add-shot')
    photo.current = button && { button, top: button.getBoundingClientRect().top, y: window.scrollY }
  }

  function rememberEdit(event) {
    if (isMobile() && event.target.type !== 'file') edit.current = { step, y: window.scrollY }
  }

  useLayoutEffect(() => {
    photo.current = null
    edit.current = null
  }, [step])

  useLayoutEffect(() => {
    const saved = photo.current
    photo.current = null
    if (!saved || !isMobile()) return
    // Thumbnails can add a whole row above the guided photo buttons.
    const top = saved.button.isConnected && saved.button.closest('.lens-views')
      ? window.scrollY + saved.button.getBoundingClientRect().top - saved.top
      : saved.y
    if (Math.abs(top - window.scrollY) >= 1) window.scrollTo({ top, behavior: 'instant' })
  }, [photoKey])

  useLayoutEffect(() => {
    const saved = edit.current
    edit.current = null
    // Leave keyboard adjustments and intentional scrolling alone.
    if (saved?.step === step && saved.y > 0 && window.scrollY === 0 && isMobile()) {
      window.scrollTo({ top: saved.y, behavior: 'instant' })
    }
  })

  return {
    onClickCapture: rememberPhoto,
    onPointerDownCapture: rememberPhoto,
    onChangeCapture: rememberEdit,
  }
}
