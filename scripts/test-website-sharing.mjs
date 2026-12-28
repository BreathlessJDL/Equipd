import {build,preview} from 'vite'
import { chromium,webkit } from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
// Local test IDs only. Playwright blocks all outbound scripts and analytics traffic.
process.env.VITE_ENABLE_ANALYTICS='true'
process.env.VITE_GOOGLE_TAG_ID='GT-TESTFIXTURE'
process.env.VITE_GA_MEASUREMENT_ID='G-TESTFIXTURE'
const config={envDir:false,logLevel:'error',build:{outDir:'node_modules/.cache/website-share-fixture',emptyOutDir:true,copyPublicDir:false},define:{
  'import.meta.env.VITE_SUPABASE_URL':JSON.stringify('https://fixture.invalid'),
  'import.meta.env.VITE_SUPABASE_ANON_KEY':JSON.stringify('fixture')
},preview:{host:'127.0.0.1',port:4198,strictPort:true,open:false}}
await build(config)
const server=await preview(config)
const origin='http://127.0.0.1:4198'
const photo=readFileSync('public/dev-seed-images/benches.jpg')
const item={id:'123',slug:'example-reformer',title:'Hampton Pilates Reformer Beds',status:'active',seller_id:'example',price_pence:184000,city:'London',condition:'like_new',quantity_available:1,listing_images:[{storage_path:'seller/item/photo.webp',sort_order:0}]}
try{
const devices=[[chromium,false],[chromium,true]]
if(!process.argv.includes('--chromium-only'))devices.push([webkit,true])
for(const [engine,phone] of devices){
const browser=await engine.launch()
try{
const p=await browser.newPage({hasTouch:phone,isMobile:phone,viewport:{width:phone?375:1280,height:840}})
p.setDefaultTimeout(11000)
p.on('pageerror',e=>console.log(e.message.slice(0,120)))
await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin===origin && u.pathname==='/brand-logos/equipd-full-logo.webp')return r.fulfill({path:'public/brand-logos/equipd-full-logo.webp'})
  if(u.origin===origin)return r.continue()
  if(u.hostname!=='fixture.invalid')return r.abort()
  const headers={'access-control-allow-origin':'*'}
  if(u.pathname.startsWith('/storage'))return r.fulfill({headers,body:photo,contentType:'image/jpeg'})
  return r.fulfill({headers,json:u.pathname==='/rest/v1/listings'?[item]:[]})
})
await p.addInitScript(()=>{
  Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.shared=data}})
  Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true})
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})
})
await p.goto(origin+'/listings/'+item.slug,{waitUntil:'domcontentloaded'})
const click=name=>p.getByRole('button',{name,exact:true}).first().click()
try{
await click('Share listing')
await p.locator('.web-item').waitFor()
assert.equal(await p.locator('.handoff-code, .share-tabs, .web-share details, .web-files').count(),0)
for(const [brand,param] of [['Facebook','u'],['WhatsApp','text']]){
  const link=new URL(await p.getByRole('link',{name:brand,exact:true}).getAttribute('href'))
  const dest=new URL(link.searchParams.get(param).split('\n').pop())
  assert.equal(dest.origin+dest.pathname,'https://www.equipd.co.uk/listings/'+item.slug)
  assert.equal(dest.searchParams.get('utm_source'),brand.toLowerCase())
  assert.equal(dest.searchParams.get('utm_campaign'),'listing_share')
  assert.equal(link.hostname,brand==='Facebook'?'www.facebook.com':'wa.me')
}
assert.equal(await p.getByRole('button',{name:/Instagram/}).count(),1)
await click('Instagram')
for(const format of ['story','post']){
  await click('Share as a '+format)
  if(!phone){
    await p.locator('.handoff-code img').waitFor()
    assert.equal(await p.locator('a[download]').getAttribute('download'),'equipd-'+format+'.png')
    await click('Back')
  }else assert.equal(await p.evaluate(()=>window.shared.files[0].name),'equipd-'+format+'.png')
}
await click('Back')
await click('More')
for(const format of ['story','post','link']){
  await p.locator('.web-files select').selectOption(format)
  await click('Share image')
  assert.equal(await p.evaluate(()=>window.shared.files[0].name),'equipd-'+format+'.png')
  assert.equal(await p.locator('a[download]').getAttribute('download'),'equipd-'+format+'.png')
}
await click('Share listing link')
assert.equal(await p.evaluate(()=>window.shared.url),'https://www.equipd.co.uk/listings/'+item.slug+'?utm_source=share_sheet&utm_medium=social&utm_campaign=listing_share')
await click('Copy caption')
assert.match(await p.evaluate(()=>window.copied),/£1,932 incl. Buyer Protection/)
await p.evaluate(()=>Object.defineProperty(navigator,'canShare',{value:()=>false,configurable:true}))
await click('Share listing link')
assert.equal(await p.evaluate(()=>window.shared.url),'https://www.equipd.co.uk/listings/'+item.slug+'?utm_source=share_sheet&utm_medium=social&utm_campaign=listing_share')
await p.evaluate(()=>Object.defineProperty(navigator,'share',{value:undefined}))
await click('Back')
await click('More')
await p.getByRole('link',{name:'Email listing'}).waitFor()
await click('Close sharing')
await p.locator('dialog.listing-share').waitFor({state:'detached'})
assert.equal(await p.evaluate(()=>window.dataLayer?.some(e=>e[1]==='listing_share_intent')||false),false)
await click('Accept all')
await click('Share listing')
await click('Copy link')
assert.ok(await p.evaluate(()=>window.dataLayer?.some(e=>e[1]==='listing_share_intent' && e[2].method==='link')))
console.log(engine.name(),phone?'mobile':'desktop','website listing sharing passed')
}catch(e){console.log((await p.locator('body').innerText()).slice(0,390));throw e}
}finally{await browser.close()}
}
}finally{server.httpServer.close()}
