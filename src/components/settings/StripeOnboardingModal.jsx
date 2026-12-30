import { BuyNowPanel } from '../BuyNowPanel'
import './StripeOnboardingModal.css'

export default function StripeOnboardingModal({ open, loading, error, onClose, onContinue }) {
  if (!open) return null
  return <BuyNowPanel icon="tag" label="Seller payouts" title="Set up payouts with Stripe" busy={loading} close={onClose}>
    <p>Stripe verifies your details and sends payouts to your bank account. You’ll need payouts set up to take payment for offers or turn on Buy Now.</p>
    <ol className="bn-steps">
      <li><strong>Confirm your details</strong>Choose the account type and industry that describe how you sell. We’ll provide your Equipd shop URL where possible.</li>
      <li><strong>Connect your bank account</strong>Enter your payout details directly with Stripe and complete any verification it requests.</li>
      <li><strong>Choose your selling options</strong>Once payouts are enabled, open My Listings. Offers stay on unless your listing is no longer available.</li>
    </ol>
    {error && <p className="bn-error" role="alert">{error}</p>}
    <button type="button" className="bn-primary" onClick={onContinue} disabled={loading}>{loading ? 'Opening Stripe…' : 'Continue to Stripe'}</button>
    <button type="button" className="bn-secondary" onClick={onClose} disabled={loading}>Maybe later</button>
  </BuyNowPanel>
}
