import { useRef, useState } from 'react'

function move(list, from, to) {
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

export default function DraftPhotos({ images, busy, change, add }) {
  const grid = useRef(null)
  const gesture = useRef(null)
  const [drag, setDrag] = useState(null)
  const [selected, select] = useState(null)
  const order = images.map((_, i) => i)
  const slots = drag ? move(order, drag.from, drag.to) : order

  function start(e, from) {
    if (busy || images.length < 2 || !e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const rect = e.currentTarget.getBoundingClientRect()
    gesture.current = { id:e.pointerId, from, to:from, x:e.clientX, y:e.clientY, rect }
  }
  function slide(e) {
    const g = gesture.current
    if (!g || e.pointerId !== g.id) return
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (!g.moved && Math.hypot(dx, dy) < 5) return
    g.moved = true
    select(null)
    const target = Array.from(grid.current.children).findIndex(el => {
      const r = el.getBoundingClientRect()
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
    })
    if (target >= 0 && target < images.length) g.to = target
    setDrag({ ...g, dx, dy })
  }
  function end(e) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    gesture.current = null
    setDrag(null)
    if (e.type !== 'pointerup' || busy) return
    if (!g.moved) return choose(g.from)
    if (g.from !== g.to) change(move(images, g.from, g.to))
  }
  function choose(n) {
    if (selected === null) return select(n)
    if (selected !== n) change(move(images, selected, n))
    select(null)
  }
  return <div className="draft-photos">
    <div className="draft-grid" ref={grid}>
      {slots.map((index,n) => <div key={n} className={drag?.to === n ? 'drop-slot' : ''}>
        <button type="button" className="draft-tile" disabled={busy || images.length === 1}
          aria-label={'Photo ' + (n+1) + (n === 0 ? ', cover' : '')} aria-pressed={selected === n}
          onPointerDown={e=>start(e,n)} onPointerMove={slide} onPointerUp={end}
          onPointerCancel={end} onLostPointerCapture={end}
          onContextMenu={e=>e.preventDefault()}
          onClick={e=>{ if (e.detail === 0) choose(n) }}>
          <img draggable="false" src={images[index]} alt="" />
        </button>
        {n === 0 && <span>Cover</span>}
        <button type="button" className="remove-shot" aria-label={'Remove photo ' + (n+1)}
          disabled={busy || !!drag} onClick={()=>{ select(null); change(images.filter((_,i)=>i !== n)) }}>×</button>
      </div>)}
      {add && <button className="add-shot" type="button" disabled={busy} onClick={add}>+ Add more</button>}
    </div>
    {drag && <img className="drag-shot" alt="" src={images[drag.from]} style={{
      top:drag.rect.top + drag.dy, left:drag.rect.left + drag.dx, width:drag.rect.width
    }}/>}
    {images.length > 1 && (!add || selected !== null) && <small role="status">{selected === null
      ? 'Drag to reorder · First photo is the cover'
      : 'Tap where you want this photo to go'}</small>}
  </div>
}
