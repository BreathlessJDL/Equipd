import ListingPhoto from '../ListingPhoto'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import '../AuthForm.css'
import { getAuthErrorMessage } from '../../lib/auth'
import { consumeImpersonationLoginMessage } from '../../lib/adminImpersonation'
import { isSupabaseConfigured, supabase } from '../../lib/supabase'
import GoogleAuthButton from './GoogleAuthButton'

function LoginForm({
  offerItem,
  idPrefix = 'login',
  redirectTo = '/',
  onSuccess,
  onSwitchToSignup,
  onForgotPassword,
  showSwitchLink = true,
  compact = false,
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const message = consumeImpersonationLoginMessage()
    if (message) setNotice(message)
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase is not configured. Add your keys to .env.local and restart the dev server.')
      return
    }

    setSubmitting(true)

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    setSubmitting(false)

    if (signInError) {
      setError(getAuthErrorMessage(signInError))
      return
    }

    setSuccess('Signed in successfully.')
    onSuccess?.({ redirectTo })
  }

  return (
    <>
      {!compact ? (
        <>
          <h2 className="auth-form__heading" id={`${idPrefix}-heading`}>
            {offerItem ? 'Log in to make an offer' : 'Log in'}
          </h2>
          {offerItem ? <>
            <div className="offer-login__item">
              {offerItem.photo && <ListingPhoto url={offerItem.photo} alt={offerItem.title} widths={[160,240]} sizes="80px" loading="eager" />}
              <div>
                <strong>{offerItem.title}</strong>
                {offerItem.meta && <small>{offerItem.meta}</small>}
                <span>{offerItem.price}</span>
              </div>
            </div>
            <p className="auth-form__lead">You’ll return to this item after signing in.</p>
          </> : <p className="auth-form__lead">Sign in with your Equipd account.</p>}
        </>
      ) : null}

      {notice ? (
        <p className="auth-form__message auth-form__message--error" role="status">
          {notice}
        </p>
      ) : null}

      <GoogleAuthButton postAuthRedirect={redirectTo} disabled={submitting} />
      <div className="auth-form__divider" aria-hidden="true">
        {offerItem ? 'or use your email' : 'or'}
      </div>

      <form className="auth-form auth-form--modal" onSubmit={handleSubmit} aria-labelledby={`${idPrefix}-heading`}>
        <div className="auth-form__field">
          <label className="auth-form__label" htmlFor={`${idPrefix}-email`}>
            Email
          </label>
          <input
            id={`${idPrefix}-email`}
            className="auth-form__input"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>

        <div className="auth-form__field">
          <label className="auth-form__label" htmlFor={`${idPrefix}-password`}>
            Password
          </label>
          <input
            id={`${idPrefix}-password`}
            className="auth-form__input"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <div className="auth-form__field-footer">
            {onForgotPassword ? (
              <button
                type="button"
                className="auth-form__inline-link"
                onClick={onForgotPassword}
              >
                Forgot password?
              </button>
            ) : (
              <Link className="auth-form__inline-link" to="/forgot-password">
                Forgot password?
              </Link>
            )}
          </div>
        </div>

        {error ? (
          <p className="auth-form__message auth-form__message--error" role="alert">
            {error}
          </p>
        ) : null}

        {success ? (
          <p className="auth-form__message auth-form__message--success" role="status">
            {success}
          </p>
        ) : null}

        <button className="auth-form__button" type="submit" disabled={submitting}>
          {submitting ? 'Signing in…' : offerItem ? 'Log in and continue' : 'Log in'}
        </button>
      </form>

      {showSwitchLink ? (
        <p className="auth-form__footer">
          {offerItem ? 'New to Equipd? ' : "Don't have an account? "}
          {onSwitchToSignup ? (
            <button type="button" className="auth-form__switch-link" onClick={onSwitchToSignup}>
              Sign up
            </button>
          ) : (
            <Link to="/signup">Sign up</Link>
          )}
        </p>
      ) : null}
    </>
  )
}

export default LoginForm
