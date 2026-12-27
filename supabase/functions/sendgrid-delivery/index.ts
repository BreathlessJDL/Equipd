import { getSupabaseAdmin } from '../_shared/supabase-admin.ts'
import { handleDelivery } from '../_shared/sendgridDelivery.js'

Deno.serve((request) =>
  handleDelivery(request, Deno.env.get('SENDGRID_EVENT_WEBHOOK_PUBLIC_KEY'), async (rows: unknown[]) => {
    const { error } = await getSupabaseAdmin().rpc('record_sendgrid_delivery', { events: rows })
    if (error) {
      console.error('SendGrid delivery batch could not be recorded')
      throw error
    }
  })
)
