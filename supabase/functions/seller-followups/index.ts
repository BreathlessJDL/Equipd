import { getSupabaseAdmin } from '../_shared/supabase-admin.ts'
import { sendTransactionalEmail } from '../_shared/transactionalEmail.ts'
import { runFollowups } from '../_shared/sellerFollowups.js'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: 405 })
  const env = (key: string) => Deno.env.get(key)?.trim() ?? ''
  const secret = env('CRON_SECRET')
  if (!secret || req.headers.get('authorization') !== 'Bearer ' + secret) {
    return new Response(null, { status: 401 })
  }
  try {
    const counts = await runFollowups(getSupabaseAdmin(), env, sendTransactionalEmail)
    return Response.json(counts, { status: counts.failed ? 502 : 200 })
  } catch {
    return Response.json({ error: 'Seller follow-up job failed' }, { status: 500 })
  }
})
