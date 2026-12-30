/* Local fixture build only. Every browser request is intercepted. */
const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 let page
 try{
 for (const [width,failure] of [[390],[1440],[320],[375,"photo"],[1280,"activate"]]){
 page=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block'})
 page.setDefaultTimeout(3200)
 const user={id:'00000000-0000-4000-8000-000000000001',email:'test@example.invalid',app_metadata:{},user_metadata:{},role:'authenticated'}
 await page.addInitScript(user=>localStorage.setItem('sb-127-auth-token',JSON.stringify({user,access_token:'fake.fixture.token',refresh_token:'fake',expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer'})),user)
 page.on('pageerror',e=>console.log('ERROR',e.message))
 await page.addInitScript(()=>{window.google={maps:{event:{removeListener(){},clearInstanceListeners(){}},places:{Autocomplete:class{
 addListener(k,fn){window.selectTown=fn;return {}}
 getPlace(){return {geometry:{location:{lat:()=>53.8,lng:()=>-1.5}},name:'Leeds',formatted_address:'Leeds, UK',address_components:[{long_name:'Leeds',types:['postal_town']}]}}
 }}}}})
 const writes=[]
 let listing={id:'00000000-0000-4000-8000-000000000002',slug:'test-listing'}
 let calls=0
 await page.route('**/*',async r=>{
 const q=r.request(),u=new URL(q.url()),p=u.pathname
 if(p.endsWith('/get_user_completed_sales_count'))return r.fulfill({json:0})
 if(p.endsWith('/listings') && u.searchParams.get('slug')==='eq.test-listing'){
   return r.fulfill({json:[{...listing,title:'Test treadmill',seller_id:'00000000-0000-4000-8000-000000000004',
     status:'active',price_pence:35000,quantity_available:1,delivery_notes:'Buyer can arrange a courier',
     listing_images:[{id:'image',storage_path:'fixture.jpg',sort_order:0}]}]})
 }
 if(p.endsWith('/equipment_products'))return r.fulfill({json:{image_storage_path:'fixture.jpg',image_status:'approved',canonical_product_key:'test',brand:'NordicTrack',canonical_product_name:'NordicTrack 1750',equipment_type:'Treadmill',model:'1750'}})
 if(p.endsWith('fixture.jpg'))return r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')})
 if(p==='/api/lens'){
 calls++
 assert(q.postDataJSON().files[0].startsWith('/9j/'))
 return r.fulfill({status:width===320?503:200,json:{type:'treadmill',brand:'nordictrack',groups:{'treadmill|nordictrack':[{model:'Commercial 1750'}]}}})}
 if(u.hostname==='127.0.0.1'&&['POST','PATCH','DELETE'].includes(q.method())){
 if(p.endsWith('/listings')){
 if(failure==='activate'&&q.postDataJSON().status==='active')return r.fulfill({status:403,json:{message:'Activation rejected'}})
 Object.assign(listing,q.postDataJSON())
 writes.push(listing.status)
 return r.fulfill({json:listing})}
 if(p.endsWith('/listing_images')){assert(q.postDataJSON().storage_path.startsWith(user.id+'/'+listing.id+'/'));writes.push('photo');return r.fulfill({json:{...q.postDataJSON(),id:'img1'}})}
 if(p.includes('/storage/')&&failure==='photo')return r.fulfill({status:400,json:{message:'Image rejected'}})
 if(p.includes('/storage/'))return r.fulfill({json:{Key:'test'}})
 return r.fulfill({json:{}})}
 if(u.hostname==='127.0.0.1')return r.fulfill({json:p.endsWith('/categories')?[{id:'test',name:'Treadmills',slug:'treadmill'}]:p.endsWith('/user')?user:p.endsWith('/profiles')?user:[]})
 if(u.hostname!=='localhost')return r.abort()
 const f='dist'+(['/listings/new','/listings/test-listing','/sell','/hub'].includes(p)?'/index.html':p)
 return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):r.fulfill({status:404})
 })
 if(width===390||width===1440){
   await page.goto('http://localhost:4312/hub')
   await page.locator(width===390?'.hub-overview__quick-actions':'.hub-overview.hub-stream').waitFor()
   await page.getByText('Reject non-essential',{exact:true}).click()
   assert.equal(await page.locator('.hub-overview.hub-stream').count(),width===390?0:1)
   if(width===390){
     const menu=page.getByLabel('Open menu',{exact:true})
     await menu.click()
     await page.locator('.home-mobile-menu__row[href="/brands"] svg path[d="M2 18l7-7 4 4 8-9M15 6h6v6"]').waitFor()
   }
   const checkStandalone=async()=>{
     const review=page.locator('.lens-review')
     assert.equal(await review.locator('progress,.edit-details').count(),0)
     assert.equal(await review.getByText('4 of 4',{exact:true}).count(),0)
     assert.equal(await review.getByRole('button',{name:'Back',exact:true}).count(),0)
     assert(await review.getByRole('button',{name:'Review listing'}).isVisible())
   }
   await page.goto('http://localhost:4312/sell?source=valuation&brand=NordicTrack&model=1750&title=NordicTrack+1750&estimatedMid=599&condition=good')
   await page.locator('.lens-review').waitFor()
   await checkStandalone()
   assert.equal(await page.locator('#listing-price').inputValue(),'599')
   assert.equal(await page.getByLabel('Title',{exact:true}).inputValue(),'NordicTrack 1750')
   await page.goto('http://localhost:4312/sell?source=valuation&equipment=test&estimatedMid=650&model=1750&condition=good')
   await page.locator('.lens-review').waitFor()
   await checkStandalone()
   assert.equal(await page.locator('#listing-price').inputValue(),'650')
   assert.equal(await page.locator('#listing-category').inputValue(),'test')
   assert.equal(await page.locator('#listing-condition').inputValue(),'good')
   await page.getByLabel('Equipment photo',{exact:true}).setInputFiles('public/dev-seed-images/treadmills.jpg')
   await page.locator('.lens-review .draft-grid img').waitFor()
   assert.equal(calls,0)
   console.log('Hub and valuation handoff passed',width)
   await page.goto('http://localhost:4312/listings/test-listing')
   const delivery=page.locator('.listing-summary__section--fulfilment')
   await delivery.waitFor()
   const actions=page.getByRole('group',{name:'Buyer actions'})
   if(width===390){
     await page.waitForFunction(()=>document.querySelector('.listing-detail__mobile-actions')?.getBoundingClientRect().bottom===innerHeight)
     await delivery.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
     const bar=await actions.boundingBox(), section=await delivery.boundingBox()
     const gap=bar.y-section.y-section.height
     assert(gap>=0 && gap<24 && bar.y+bar.height<850)
     await page.evaluate(()=>window.scrollBy({top:80,behavior:'instant'}))
     assert((await actions.boundingBox()).y<bar.y)
   }else{
     assert.equal(await actions.count(),0)
     assert(await page.locator('.listing-summary__actions').isVisible())
   }
 }
 await page.goto('http://localhost:4312/listings/new')
 const click=name=>page.getByRole('button',{name,exact:true}).first().click()
 await page.locator('.lens-pick').waitFor()
 if(width>=900)assert((await page.locator('.lens').first().boundingBox()).width>=Math.min(width*.85,1000))
 if(await page.getByText('Reject non-essential',{exact:true}).isVisible())await click('Reject non-essential')
 await page.locator('input[type=file]').last().setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')})
 await click('Continue')
 if(width===320){
 await page.getByText('Lens could not',{exact:false}).waitFor()
 await click('Enter details manually')
 await click('Continue')
 await page.getByText('Choose an equipment type.').waitFor()
 await page.getByLabel('Equipment type',{exact:true}).selectOption('treadmill')
 await click('Continue')
 await page.getByText('Choose a brand or',{exact:false}).waitFor()
 await page.getByLabel('Brand',{exact:true}).selectOption('NordicTrack')
 }
 await page.locator('.stage-2').waitFor()
 await click('Continue')
 if(width===320)await click('Continue without a model')
 else{await page.waitForFunction(()=>document.querySelector('.lens-choice img')?.naturalWidth>0);await click('Commercial 1750');await click('Use selected model')}
 await page.locator('#listing-title').waitFor()
 assert(await page.getByText('4 of 4',{exact:true}).isVisible())
 assert(await page.getByRole('button',{name:'Back',exact:true}).isVisible())
 assert(await page.locator('.edit-details').isVisible())
 console.log(width,calls,await page.locator('#listing-title').inputValue(),await page.locator('#listing-category').inputValue(),await page.evaluate(()=>document.documentElement.scrollWidth))
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 assert.equal(await page.locator('#listing-category').inputValue(),'test')
 await page.locator('#listing-price').fill('599')
 await page.locator('#listing-rating').selectOption('home_use')
 await page.locator('.lens-pay').getByText('Your payout',{exact:true}).waitFor()
 assert.equal(await page.locator('.lens-review .draft-grid img').count(),1)
 const boxes=await page.evaluate(()=>['#listing-title','#listing-condition','#listing-rating','#listing-price','.lens-review .lens-value','.lens-pay','.lens-methods','#listing-description'].map(q=>document.querySelector(q).getBoundingClientRect().toJSON()))
 const [title,condition,use,price,value,payout,methods,description]=boxes
 assert(condition.top>title.bottom && Math.abs(condition.top-use.top)<2 && use.left>condition.right)
 assert(price.top>condition.bottom && Math.abs(price.top-value.top)<2 && value.left>price.right)
 if(width>=900){
  assert(payout.left>title.right && methods.left>price.right && description.top>price.bottom)
  assert((await page.locator('.lens-review').boundingBox()).width>=Math.min(width*.85,1000))
 }else assert(payout.top>price.bottom && methods.top>payout.bottom && description.top>methods.bottom)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
 assert(await page.locator('.lens-progress button').evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}))
 assert((await page.locator('.lens-pay').innerText()).includes('587.02'))
 await page.screenshot({path:'../screen-'+width+'.png'})
 await page.locator('#listing-price').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
 await page.screenshot({path:'../step4-'+width+'.png'})
 await click('Value your equipment')
 await page.locator('dialog[open]').waitFor()
 await page.locator('dialog[open]').getByRole('button',{name:'Close'}).click()
 const quantity=page.locator('#listing-quantity')
 assert(await quantity.isVisible())
 assert((await quantity.boundingBox()).y>await page.locator('#listing-price').evaluate(el=>el.getBoundingClientRect().bottom))
 await quantity.fill('3')
 await page.locator('.lens-pay').getByText('You’ll receive per item',{exact:true}).waitFor()
 await quantity.fill('1')
 await page.locator('.lens-more summary').click()
 assert(await page.locator('#listing-colour').isVisible())
 await page.locator('.lens-more summary').click()
 await page.locator('#listing-description').fill('Treadmill for sale')
 await page.locator('#listing-condition').selectOption('good')
 await page.locator('.listing-location-autocomplete input').fill('Leeds')
 await page.waitForFunction(()=>window.selectTown!==undefined)
 await page.evaluate(()=>window.selectTown())
 await page.locator('[value=seller_delivery]').check({force:true})
 await page.locator('#listing-delivery-range').fill('10')
 await click('Review listing')
 await page.getByRole('button',{name:'Publish listing'}).waitFor()
 await click('Back to editing')
 await click('Review listing')
 await click('Publish listing')
 if(failure){
  await page.getByText('Check your saved draft',{exact:true}).waitFor()
  assert.deepStrictEqual(writes,failure==='photo'?['draft']:['draft','photo'])
  assert.equal(listing.status,'draft')
  console.log('PASS retained draft on',failure,'failure')
  await page.close()
  continue
 }
 await page.waitForURL('**/listings/nordictrack-*')
 assert.deepStrictEqual(writes,['draft','photo','active'])
 assert.equal(listing.rating,'home_use')
 assert.equal(listing.price_pence,59900)
 assert.equal(listing.brand,'NordicTrack')
 console.log(writes,listing.city)
 await page.close()
 }
 }catch(e){console.log(e.message.slice(0,450),(await page.locator('body').innerText()).slice(-600));process.exitCode=1}
 finally{await browser.close()}
})()
