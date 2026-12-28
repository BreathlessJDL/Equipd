import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import sharp from 'sharp'
import handler from '../api/listing-share-image.js'
import {shareDetails, shareableListing} from '../src/lib/listingShare.js'
import {buildListingPageSeo} from '../src/lib/listingPageSeo.js'

const item={slug:'bench-test',status:'active',title:'Adjustable bench',city:'London',condition:'good',
  price_pence:15000,postcode:'NW1 1AA',description:'Private note',seller_id:'private',
  listing_images:[{storage_path:'owner/bench/main.jpg',url:'https://fixture.invalid/main.jpg'}]}
assert.deepEqual(shareDetails(item),{title:item.title,meta:'London · Good',ask:'£150',total:'£157.50 incl. Buyer Protection'})
assert.equal(shareDetails({...item,city:'NW1 1AA'}).meta,'Good')
for(const change of [{status:'draft'},{status:'sold'},{status:'reserved'},{quantity_available:0},
  {seller_is_hidden_from_marketplace:true},{is_test_data:true},{reserved:true}]){
  const hidden={...item,...change}
  assert(!shareableListing(hidden))
  assert.doesNotMatch(buildListingPageSeo({listing:hidden}).openGraph['og:image'],/listing-share-image/)
}
process.env.VITE_SUPABASE_URL='https://fixture.invalid'
process.env.VITE_SUPABASE_ANON_KEY='anon'
let result=item
const calls=[]
globalThis.fetch=async (url,opts)=>{
  const u=new URL(url.url || url)
  calls.push(u.pathname)
  if(u.pathname==='/rest/v1/listings_public_browse'){
    assert.equal(u.searchParams.get('slug'),'eq.bench-test')
    assert.equal(u.searchParams.get('status'),'eq.active')
    return Response.json(result?[result]:[])
  }
  assert.equal(opts.redirect,'error')
  assert.equal(u.href,'https://fixture.invalid/storage/v1/object/public/listing-images/owner/bench/main.jpg')
  return new Response(readFileSync('public/dev-seed-images/benches.jpg'))
}
async function run(){
  const res={setHeader(){},status(code){this.code=code;return this},end(bytes){this.image=bytes},redirect(code,url){this.code=code;this.url=url}}
  await handler({method:'GET',query:{slug:item.slug}},res)
  return res
}
const valid=await run()
assert.equal(valid.code,200)
const image=await sharp(valid.image).metadata()
assert.deepEqual([image.width,image.height,image.format],[1200,630,'jpeg'])
assert.equal(image.exif,undefined)
result=null
assert.equal((await run()).code,404)
result={...item,listing_images:[{storage_path:'../unsafe'}]}
assert.equal((await run()).code,302)
assert.equal(calls.filter(path=>path.startsWith('/storage')).length,1)
console.log('Listing share permissions, privacy, public cover and link preview passed')
