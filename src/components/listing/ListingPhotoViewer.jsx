import { useRef, useState, useEffect, useLayoutEffect } from 'react'
import { ArrowLeftIcon, ArrowRightIcon } from '../icons/NavIcons'
import './ListingPhotoViewer.css'

const clamp = (n, limit) => Math.max(-limit, Math.min(limit, n))
const initial = { x: 0, y: 0, scale: 1 }
function geometry(points) {
  const [a, b = a] = points
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(b.x - a.x, b.y - a.y) }
}

export default function ListingPhotoViewer({ photos, title, index, move, close }) {
  const dialog = useRef(null),
    image = useRef(null)
  const [view, setView] = useState(initial)
  const touches = useRef(new Map()),
    gesture = useRef(null),
    last = useRef(null)
  useLayoutEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
      }
      if (e.key === 'ArrowLeft') move(-1)
      if (e.key === 'ArrowRight') move(1)
    }
    const resize = () => setView(initial)
    document.addEventListener('keydown', key)
    window.addEventListener('resize', resize)
    return () => {
      document.removeEventListener('keydown', key)
      window.removeEventListener('resize', resize)
    }
  }, [close, move])
  useLayoutEffect(() => {
    setView(initial)
    last.current = null
  }, [index])
  function transform(scale, from = view, anchor = { x: 0, y: 0 }, to = anchor) {
    const img = image.current
    const fit = Math.min(img.clientWidth / img.naturalWidth, img.clientHeight / img.naturalHeight)
    if (!Number.isFinite(fit)) return
    scale = Math.min(5, Math.max(1, scale))
    const dx = Math.max(0, (fit * img.naturalWidth * scale - img.clientWidth) / 2)
    const dy = Math.max(0, (fit * img.naturalHeight * scale - img.clientHeight) / 2)
    setView({
      scale,
      x: clamp(to.x + ((from.x - anchor.x) * scale) / from.scale, dx),
      y: clamp(to.y + ((from.y - anchor.y) * scale) / from.scale, dy),
    })
  }
  function point(e) {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }
  }
  function start(e) {
    if (e.button !== 0 || touches.current.size === 2) return
    e.currentTarget.setPointerCapture(e.pointerId)
    touches.current.set(e.pointerId, point(e))
    gesture.current = { ...geometry(touches.current.values()), view, pinch: touches.current.size === 2 }
  }
  function drag(e) {
    if (!touches.current.has(e.pointerId)) return
    touches.current.set(e.pointerId, point(e))
    const g = gesture.current,
      now = geometry(touches.current.values())
    if (g.d || g.view.scale > 1) transform(g.view.scale * (g.d ? now.d / g.d : 1), g.view, g, now)
  }
  function finish(e) {
    if (!touches.current.delete(e.pointerId)) return
    const g = gesture.current,
      p = point(e)
    if (touches.current.size) {
      gesture.current = { ...geometry(touches.current.values()), view, pinch: true }
      last.current = null
      return
    }
    if (g.pinch || e.type !== 'pointerup') return
    const dx = p.x - g.x,
      dy = p.y - g.y
    if (g.view.scale === 1 && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      move(dx < 0 ? 1 : -1)
    } else if (Math.hypot(dx, dy) < 10) {
      const prev = last.current
      if (prev && e.timeStamp - prev.t < 320 && Math.hypot(p.x - prev.x, p.y - prev.y) < 32) {
        transform(view.scale > 1 ? 1 : 2.5, view, p)
        last.current = null
      } else last.current = { ...p, t: e.timeStamp }
    }
  }
  return (
    <dialog className="photo-viewer" ref={dialog} onCancel={e => { e.preventDefault(); close() }} role="dialog" aria-label="Listing photo viewer">
      <header>
        <span aria-live="polite">
          {index + 1} / {photos.length}
        </span>
        <button aria-label="Close viewer" onClick={close}>
          ×
        </button>
      </header>
      <div
        className="photo-canvas"
        onPointerDown={start}
        onPointerMove={drag}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      >
        <img
          ref={image}
          draggable={false}
          src={photos[index]}
          alt={title + ' — photo ' + (index + 1)}
          style={{ transform: 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')' }}
        />
      </div>
      <footer>
        {photos.length > 1 && (
          <button aria-label="Previous photo" onClick={() => move(-1)}>
            <ArrowLeftIcon />
          </button>
        )}
        <button
          aria-label="Zoom out"
          disabled={view.scale === 1}
          onClick={() => transform(view.scale - 1)}
        >
          −
        </button>
        <button aria-label="Reset zoom" onClick={() => setView(initial)}>
          {Math.round(view.scale * 100)}%
        </button>
        <button
          aria-label="Zoom in"
          disabled={view.scale === 5}
          onClick={() => transform(view.scale + 1)}
        >
          +
        </button>
        {photos.length > 1 && (
          <button aria-label="Next photo" onClick={() => move(1)}>
            <ArrowRightIcon />
          </button>
        )}
      </footer>
    </dialog>
  )
}
