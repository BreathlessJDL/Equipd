import { getSupabaseAdmin } from '../_shared/supabase-admin.ts'
import { handleDelivery } from '../_shared/sendgridDelivery.js'

function recorder(name: string) {
  return async (events: unknown[]) => {
    const { error } = await getSupabaseAdmin().rpc(name, { events })
    if (error) throw error
  }
}

Deno.serve((request) =>
  handleDelivery(request, Deno.env.get('SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY'),
    recorder('record_sendgrid_delivery'), recorder('record_seller_update_events'))
)
