import assert from 'node:assert/strict'
import { notificationPhotos } from '../src/lib/notificationPhotos.js'

const order = '00000000-0000-4000-8000-000000000001'
const offer = '00000000-0000-4000-8000-000000000002'
const gone = '00000000-0000-4000-8000-000000000003'
const listing = '00000000-0000-4000-8000-000000000004'
const events = ['/orders/'+order, '/hub?section=offers&offerId='+offer,
  '/hub?section=selling&tab=offers&offerId='+gone, '/orders/'+order, '/listing/test', null]
const rows = events.map((link_url,id)=>({link_url,id}))
const tables = {
  orders_client:[{id:order,listing_id:listing}],
  offers:[{id:offer,listing_id:listing}],
  listings:[{id:listing,slug:'test'}],
  listing_images:[{listing_id:listing,storage_path:'second',sort_order:1},
    {listing_id:listing,storage_path:'cover',sort_order:0}],
}
const calls = []
const client = {
  from(table) {
    calls.push(table)
    return {select:()=>({in:(key,ids)=>({data:tables[table].filter(row=>ids.includes(row[key]))})})}
  },
}
const result = await notificationPhotos(rows,client,x=>x)
assert.deepEqual(rows.map(row=>result.get(row.id)),['cover','cover',undefined,'cover','cover',undefined])
assert(!calls.includes('orders'))
assert.equal(calls.filter(table=>table==='listing_images').length,1)
console.log('PASS participant order view, legacy links, missing records and shared cover')
