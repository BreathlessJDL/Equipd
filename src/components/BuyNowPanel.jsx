import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import ReceiptIcon from './hub/ReceiptIcon'
import './BuyNow.css'

export function PanelTitle({ icon, label, children, id }) {
  return <div className="bn-heading">
    <span className="bn-icon"><ReceiptIcon name={icon} /></span>
    <div><span className="bn-label">{label}</span><h2 id={id}>{children}</h2></div>
  </div>
}

export function BuyNowPanel({ icon, label, title, close, busy, children }) {
  const dialog = useRef(null)
  const id = useId()
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])
  return createPortal(
    <dialog ref={dialog} className="bn-panel" aria-labelledby={id}
      onCancel={event => { event.preventDefault(); if (!busy) close() }}>
      <div className="bn-layout">
        <PanelTitle icon={icon} label={label} id={id}>{title}</PanelTitle>
        <button type="button" className="bn-close" aria-label="Close" disabled={busy} onClick={close}>×</button>
        {children}
      </div>
    </dialog>, document.body)
}
