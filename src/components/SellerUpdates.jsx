import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import './SellerUpdates.css'

export const sellerUpdatesVersion = 'seller_updates_v1'

export function SellerUpdatesChoice({ checked, disabled, onChange }) {
  return <label className="seller-choice">
    <input type="checkbox" checked={checked} disabled={disabled}
      onChange={event => onChange(event.target.checked)} />
    <span>Email me about new Equipd features, selling tips and marketplace news.
      <small>Optional. Unsubscribe at any time.</small>
    </span>
  </label>
}

export function EmailPreferences() {
  const [enabled, setEnabled] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)
  const [attempt, retry] = useState(0)
  const [blocked, setBlocked] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    let current = true
    if (saving || error) return
    let loading = false
    async function load() {
      if (document.hidden || loading) return
      loading = true
      try {
        const { data, error } = await supabase.rpc('seller_update_state')
        if (error || typeof data?.enabled !== 'boolean' || typeof data.blocked !== 'boolean') throw new Error()
        if (current) {
          setBlocked(data.blocked)
          setEnabled(data.enabled)
          setError(false)
        }
      } catch {
        if (current) {
          setEnabled(null)
          setError(true)
        }
      } finally { loading = false }
    }
    load()
    window.addEventListener('focus', load)
    document.addEventListener('visibilitychange', load)
    return () => {
      current = false
      window.removeEventListener('focus', load)
      document.removeEventListener('visibilitychange', load)
    }
  }, [attempt, saving, error])

  async function change(next) {
    setError(false)
    setSaved(false)
    setSaving(true)
    try {
      const result = await supabase.rpc('set_my_seller_updates', { p_enabled: next })
      if (result.error || result.data !== next) throw new Error()
      setEnabled(next)
      setSaved(true)
    } catch {
      setEnabled(null)
      setError(true)
    } finally { setSaving(false) }
  }

  return <section className="settings-card seller-email" aria-labelledby="seller-email-heading">
    <h2 className="settings-card__title" id="seller-email-heading">Email preferences</h2>
    <p className="settings-card__lead">Your message, order and payment notifications stay the same.</p>
    {enabled !== null && <SellerUpdatesChoice checked={enabled} disabled={saving || blocked} onChange={change} />}
    {error ? <p role="alert">We couldn’t verify your preference. <button type="button"
      onClick={() => { setError(false); retry(n => n + 1) }}>Check again</button></p>
      : <small role="status">{saving ? 'Saving…' : enabled === null ? 'Checking preference…'
        : blocked ? 'Unsubscribed by email. To restart updates, check your email preferences in a previous Equipd email or contact support.'
        : saved ? (enabled ? 'Saved · Updates on' : 'Saved · Updates off') : 'Changes save automatically.'}</small>}
  </section>
}
