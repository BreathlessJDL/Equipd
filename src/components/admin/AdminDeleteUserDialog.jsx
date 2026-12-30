import { useEffect, useRef, useState } from 'react'
import { adminCloseAccount } from '../../lib/accountDeletion'

export default function AdminDeleteUserDialog({ target, onCancel, onClosed }) {
  const dialog = useRef(null)
  const [evaluation, setEvaluation] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState('')

  useEffect(() => {
    const node = dialog.current
    node.showModal()
    let active = true
    adminCloseAccount(target.id, { evaluateOnly: true }).then(result => {
      if (active) setEvaluation(result.evaluation)
    }).catch(err => {
      if (active) setError(err.message)
    })
    return () => {
      active = false
      node.close()
    }
  }, [target.id])

  async function submit(event) {
    event.preventDefault()
    if (busy || confirmation !== 'DELETE' || !evaluation?.allowed) return
    const form = event.currentTarget
    const fields = new FormData(form)
    setBusy(true)
    setError('')
    try {
      const result = await adminCloseAccount(target.id, {
        password: fields.get('password'),
        adminReason: fields.get('reason'),
        confirmationText: confirmation,
      })
      if (result.closed || result.ok) onClosed(Boolean(result.closed), result.googleLinked)
      else setEvaluation(result.evaluation)
    } catch (err) {
      setError(err.message)
    } finally {
      form.elements.password.value = ''
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="admin-users__dialog admin-users__delete" aria-labelledby="delete-title"
      onCancel={event => { event.preventDefault(); if (!busy) onCancel() }}>
      <h2 id="delete-title" className="admin-users__dialog-title">Delete user?</h2>
      <p><strong>{target.username || target.displayName}</strong><br />{target.email}</p>
      {!evaluation && !error && <p role="status">Checking account and payment status…</p>}
      {error && <p className="admin-users__action-error" role="alert">{error}</p>}
      {evaluation?.allowed === false && (
        <div role="alert">
          <strong>Deletion blocked</strong>
          {evaluation.blockers.map(item => <p key={item.code}>{item.message}</p>)}
        </div>
      )}
      <form onSubmit={submit}>
        {evaluation?.allowed && (
          <>
            <p className="admin-users__dialog-copy">
              This permanently disables sign-in, hides listings and removes personal profile details
              and ordinary enquiries. Required transaction records remain. This action is logged.
            </p>
            {evaluation.googleLinked && (
              <p className="admin-users__dialog-copy">
                This closes the Equipd account. The Google sign-in link remains on the disabled
                record for manual review. The user’s Google account is unaffected.
              </p>
            )}
            <label>Reason
              <select name="reason" required defaultValue="">
                <option value="" disabled>Select a reason</option>
                <option value="user_request">Verified user request</option>
                <option value="duplicate">Duplicate account</option>
                <option value="test_account">Test account</option>
                <option value="moderation">Moderation decision</option>
              </select>
            </label>
            <label>Your admin password<input name="password" required type="password" autoComplete="current-password" /></label>
            <label>Type DELETE to confirm
              <input autoComplete="off" value={confirmation} onChange={e => setConfirmation(e.target.value)} />
            </label>
          </>
        )}
        <div className="admin-users__dialog-actions">
          <button type="button" className="admin-users__dialog-cancel" disabled={busy} onClick={onCancel}>Cancel</button>
          {evaluation?.allowed && (
            <button className="admin-users__danger-btn" disabled={busy || confirmation !== 'DELETE'}>
              {busy ? 'Deleting…' : 'Delete permanently'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
