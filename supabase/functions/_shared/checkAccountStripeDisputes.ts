import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { getStripe } from './stripe.ts'
import { isOpenStripeDispute } from './accountDeletionStripeDisputes.js'

const PAGE_SIZE = 100
export async function checkAccountStripeDisputes(admin: SupabaseClient, userId: string) {
  try {
    const refs = new Set<string>()
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await admin.from('payments')
        .select('id,status,stripe_charge_id,stripe_payment_intent_id')
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
        .order('id').range(offset, offset + PAGE_SIZE - 1)
      if (error || !data) throw new Error('Payment history unavailable')
      for (const row of data) {
        const intent = row.stripe_payment_intent_id?.trim()
        const charge = row.stripe_charge_id?.trim()
        if (intent) refs.add(intent)
        else if (charge) refs.add(charge)
        else if (row.status === 'paid') throw new Error('Missing charge reference')
      }
      if (data.length < PAGE_SIZE) break
    }

    // Checkout sessions are created on the platform. Seller transfers do
    // not make their Connect accounts the owners of these charges.
    const ids = new Set<string>()
    if (refs.size) {
      const stripe = getStripe()
      for (const ref of refs) {
        const filter = ref.startsWith('pi_') ? { payment_intent: ref } : { charge: ref }
        for await (const dispute of stripe.disputes.list({ ...filter, limit: 100 })) {
          if (isOpenStripeDispute(dispute)) ids.add(dispute.id)
        }
      }
    }
    return { ok: true, openCount: ids.size }
  } catch (error) {
    return { ok: false, openCount: 0, error: error instanceof Error ? error.message : String(error) }
  }
}
