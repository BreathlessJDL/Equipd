import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts'
import { getStripe, getAppBaseUrl, isConnectAccountReady } from '../_shared/stripe.ts'
import { getSupabaseAdmin, getAuthenticatedUser } from '../_shared/supabase-admin.ts'
import { checkIntent, reminderStage } from '../_shared/buyNow.js'
import { sendTransactionalEmail } from '../_shared/transactionalEmail.ts'
import { sendPaymentCapturedMarketplaceEmails } from '../_shared/marketplaceEmail.ts'
import { notifyIndexNowAfterPaymentCapture } from '../_shared/indexNowEdgeNotify.ts'

const db = getSupabaseAdmin()
const stripe = getStripe()
const requests = () => db.from('buy_now_requests')
type Row = {
  id: string; listing_id: string; seller_id: string; buyer_id: string; state: string
  intent_id: string | null; session_id: string | null; order_id: string | null
  checkout_until: string; deadline: string; authorised_at: string; price_pence: number
  protection: number; notice_stage: number; paid_notified: boolean
}

async function advance(row: Row, action: string, args = {}): Promise<Row> {
  const { data, error } = await db.rpc('advance_buy_now', { p_id: row.id, p_action: action, ...args })
  if (error || !data) throw new Error('Invalid transaction state')
  return data
}

async function ready(seller: string) {
  const { data } = await db.from('profiles').select('stripe_account_id,stripe_onboarding_complete')
    .eq('id',seller).single()
  if (!data?.stripe_account_id || !data.stripe_onboarding_complete) return false
  const account = await stripe.accounts.retrieve(data.stripe_account_id)
  return isConnectAccountReady(account) && account.capabilities?.transfers === 'active'
}

async function start(buyer: string, listing: string, price: number, method: string) {
  const { data: item } = await db.from('listings').select('seller_id,title').eq('id',listing).single()
  if (!item || !(await ready(item.seller_id))) return errorResponse('Seller payout setup unavailable',409)
  const { data, error } = await db.rpc('reserve_buy_now', {
    p_listing: listing, p_buyer: buyer, p_price: price, p_method: method,
  })
  if (error) return errorResponse('Listing unavailable or checkout already open',409)
  const row: Row = data
  const metadata = { buy_now_id: row.id }
  const session = await stripe.checkout.sessions.create({
    mode:'payment', payment_method_types:['card'], metadata,
    payment_intent_data:{capture_method:'manual', metadata},
    line_items: [
      {quantity:1,price_data:{currency:'gbp',unit_amount:row.price_pence,product_data:{name:item.title}}},
      {quantity:1,price_data:{currency:'gbp',unit_amount:row.protection,product_data:{name:'Buyer Protection'}}},
    ],
    custom_text:{submit:{message:'Your card will be authorised now and charged only after the seller confirms availability within 24 hours.'}},
    success_url:getAppBaseUrl()+'/hub?buy_now=return',
    cancel_url:getAppBaseUrl()+'/hub?buy_now=checkout',
    expires_at:Math.floor(Date.parse(row.checkout_until)/1000),
  },{idempotencyKey:'buy-now-'+row.id})
  const result = await requests().update({session_id:session.id}).eq('id',row.id).eq('state','checkout')
    .select('id').single()
  if (result.error || !session.url) throw new Error('Cannot attach session')
  return jsonResponse({url:session.url})
}

async function notify(row: Row) {
  if (row.state === 'paid' && row.order_id && !row.paid_notified) {
    const { data } = await db.from('orders').select('payment_id').eq('id',row.order_id).single()
    if (data) await notifyIndexNowAfterPaymentCapture(db,data.payment_id,'buy-now')
    const results = await sendPaymentCapturedMarketplaceEmails(row.order_id)
    if (!results.buyerResult.ok || !results.sellerResult.ok) throw new Error('Order notification failed')
    await requests().update({paid_notified:true}).eq('id',row.id).throwOnError()
  }
  const stage = reminderStage(row,Date.now())
  if (stage === null) return
  const { data } = await db.auth.admin.getUserById(row.seller_id)
  if (!data.user?.email || !data.user.email_confirmed_at) throw new Error('Missing recipient')
  const subject = stage ? 'Reminder: confirm your Buy Now order' : 'Buy Now order: confirm availability'
  const deadline = new Date(row.deadline).toLocaleString('en-GB',{timeZone:'Europe/London'})
  const claim = await requests().update({notice_stage:stage}).eq('id',row.id).eq('state','authorised')
    .eq('notice_stage',row.notice_stage).select('id').maybeSingle()
  if (claim.error) throw claim.error
  if (!claim.data) return
  const sent = await sendTransactionalEmail({
    to:data.user.email, templateKey:'buy_now_confirmation',
    dynamicData:{subject, title:subject, preheader:'The buyer has authorised payment.',
      body:'<p>Confirm availability in My Hub by '+deadline+' UK time. Do not hand over the equipment until payment is collected.</p>',
      cta_text:'Review order',cta_url:getAppBaseUrl()+'/hub'},
  })
  if (!sent.ok) {
    await requests().update({notice_stage:row.notice_stage}).eq('id',row.id).eq('notice_stage',stage)
    throw new Error('Confirmation email failed')
  }
}

async function reconcile(row: Row): Promise<Row> {
  if (['paid','cancelled'].includes(row.state)) return row
  if (!row.session_id) {
    // A session URL is never exposed until attached. Allow Stripe expiry first.
    if (Date.now()>Date.parse(row.checkout_until)+60000) return advance(row,'release')
    return row
  }
  let id = row.intent_id
  if (!id) {
    const s = await stripe.checkout.sessions.retrieve(row.session_id)
    if (s.metadata?.buy_now_id !== row.id || s.amount_total !== row.price_pence+row.protection ||
        s.currency !== 'gbp') throw new Error('Checkout mismatch')
    if (s.status === 'open') return row
    if (s.status === 'expired') return advance(row,'release')
    if (s.status !== 'complete' || typeof s.payment_intent !== 'string') throw new Error('Unexpected session')
    id = s.payment_intent
  }
  const intent = await stripe.paymentIntents.retrieve(id,{expand:['latest_charge']})
  const charge = typeof intent.latest_charge === 'object' ? intent.latest_charge : null
  const action = checkIntent(row,intent)
  const args = {p_intent:id}
  if (action==='release') return advance(row,'release',args)
  if (action==='paid') return advance(row,'paid',{...args,p_charge:charge?.id})
  if (action==='authorise') {
    if (!charge) throw new Error('Missing authorisation')
    row = await advance(row,'authorise',{...args,p_authorised:new Date(charge.created*1000).toISOString()})
  }
  if (row.state==='authorised' && Date.now()>=Date.parse(row.deadline)) {
    row=await advance(row,'timeout')
  }
  if (row.state==='cancelling') {
    const cancelled=await stripe.paymentIntents.cancel(id,{}, {idempotencyKey:'cancel-'+row.id})
    if (cancelled.status==='canceled') return advance(row,'release',args)
  }
  if (action==='capture') {
    const before=charge?.payment_method_details?.card?.capture_before
    if (!before || before*1000<=Date.now()) throw new Error('Capture deadline unavailable or expired')
    const captured=await stripe.paymentIntents.capture(id,{
      amount_to_capture:row.price_pence+row.protection,expand:['latest_charge'],
    },{idempotencyKey:'capture-'+row.id})
    if (checkIntent(row,captured)==='paid') return advance(row,'paid',{...args,p_charge:charge?.id})
  }
  return row
}

async function tick() {
  const {data,error}=await requests().select('*')
    .or('state.in.(checkout,authorised,capturing,cancelling),and(state.eq.paid,paid_notified.eq.false)')
    .lte('next_check',new Date().toISOString()).order('next_check').limit(20)
  if (error) throw error
  let failures=0
  for (const row of data) {
    try {
      await requests().update({next_check:new Date(Date.now()+60000).toISOString()}).eq('id',row.id).throwOnError()
      const fresh=await reconcile(row)
      await notify(fresh)
    } catch {
      console.error('Buy Now reconciliation required',row.id,row.state)
      failures++
    }
  }
  if (!failures) await db.from('buy_now_control').update({heartbeat:new Date().toISOString()})
    .eq('singleton',true).throwOnError()
  return jsonResponse({failures}, failures ? 502 : 200)
}

Deno.serve(async req=>{
  const cors=handleCors(req)
  if (cors) return cors
  if (req.method!=='POST') return errorResponse('POST required',405)
  try {
    const secret=Deno.env.get('CRON_SECRET')
    if (secret && req.headers.get('Authorization')==='Bearer '+secret) return await tick()
    const user=await getAuthenticatedUser(req)
    if (!user?.email_confirmed_at) return errorResponse('Verified account required',403)
    const {action,id,price,method}=await req.json()
    if (action==='start') {
      const {data:status}=await db.rpc('buy_now_status',{p_listing:id})
      if (!status?.available) return errorResponse('Buy Now unavailable',409)
      return await start(user.id,id,price,method)
    }
    const {data:row}=await requests().select('*').eq('id',id).single()
    if (!row) return errorResponse('Unavailable',404)
    if (action==='refresh' && row.buyer_id===user.id && row.state==='checkout') {
      const fresh=await reconcile(row)
      return jsonResponse({state:fresh.state})
    }
    if (row.seller_id!==user.id || !['confirm','decline'].includes(action)) return errorResponse('Forbidden',403)
    if (action==='confirm' && !(await ready(user.id))) return errorResponse('Check payout setup',409)
    const locked=await advance(row,action,{p_actor:user.id})
    const result=await reconcile(locked)
    return jsonResponse({state:result.state})
  } catch {
    return errorResponse('Unable to confirm the change. Check My Hub before trying again.',409)
  }
})
