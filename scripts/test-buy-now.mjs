import assert from 'node:assert/strict'
import { checkIntent, reminderStage } from '../supabase/functions/_shared/buyNow.js'
import { build } from 'vite'
import { chromium } from 'playwright-core'

const now = Date.now()
const row = { id:'test', price_pence:50000, protection:2500, state:'authorised',
  authorised_at:new Date(now).toISOString(), deadline:new Date(now+86400000).toISOString(), notice_stage:-1 }
const intent = { id:'pi_test', metadata:{buy_now_id:'test'}, amount:52500, amount_capturable:52500,
  capture_method:'manual', currency:'gbp', status:'requires_capture' }
for (const [state,action] of Object.entries({checkout:'authorise',authorised:'wait',capturing:'capture',cancelling:'cancel'}))
  assert.equal(checkIntent({...row,state},intent),action)
for (const wrong of [{amount:1},{currency:'usd'},{capture_method:'automatic'},{metadata:{}},{amount_capturable:100}])
  assert.throws(()=>checkIntent(row,{...intent,...wrong}))
assert.equal(checkIntent(row,{...intent,status:'canceled'}),'release')
const paid = {...intent,status:'succeeded',amount_received:52500,latest_charge:{captured:true}}
assert.throws(()=>checkIntent(row,paid))
assert.equal(checkIntent({...row,state:'capturing'},paid),'paid')
for (const [h,stage] of [[0,0],[6,6],[20,20],[24,null]]) assert.equal(reminderStage(row,now+h*3600000),stage)
assert.equal(reminderStage({...row,notice_stage:6},now+7*3600000),null)
console.log('Payment decisions, mismatch rejection and reminders passed')

const result=await build({
  configFile:false,envDir:false,publicDir:false,logLevel:'error',
  build:{write:false,lib:{entry:'fixture',name:'buyTest',formats:['iife']}},
  plugins:[{
    name:'offline',
    resolveId(id){if(id.endsWith('fixture'))return '\0fixture'},
    transform(_,id){if(id.replaceAll('\\','/').endsWith('/lib/supabase.js')) return 'export const supabase=window.fake; export const isSupabaseConfigured=false'},
    load(id){if(id==='\0fixture')return `
      import React from 'react'
      import {createRoot} from 'react-dom/client'
      import {MemoryRouter} from 'react-router-dom'
      import {BuyNow, BuyNowHub} from '/src/components/BuyNow.jsx'
      import '/src/components/ListingDetail.css'
      window.React=React
      const item={id:'listing',title:'Test treadmill',price_pence:50000,collection_available:true,courier_available:false}
      const root=createRoot(document.getElementById('app'))
      window.renderMode=mode=>root.render(React.createElement(MemoryRouter,{},mode==='hub'
        ? React.createElement(BuyNowHub)
        : React.createElement(BuyNow,{key:mode,listing:item,owner:mode==='seller',requireAuth:()=>true})))
    `}
  }]
})
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const width of [320,390,1280]){
    const page=await browser.newPage({viewport:{width,height:700}})
    page.setDefaultTimeout(3500)
    page.on('pageerror',e=>console.error(e.message))
    await page.route('**/*',r=>r.abort())
    await page.setContent('<!DOCTYPE html><div id="app" class="listing-summary__actions"></div>')
    await page.evaluate(()=>{
      window.process={env:{NODE_ENV:'production'}}
      window.calls=[]
      window.fake={rpc:async(name,args)=>{
        window.calls.push([name,args])
        if(name==='my_buy_now')return {data:[{id:'test',side:'seller',title:'Test treadmill',price_pence:50000,seller_fee:1000,method:'collection',state:'authorised',deadline:new Date().toISOString()}]}
        return {data:{available:true,eligible:true,onboarded:true,strikes:0}}
      },functions:{invoke:async(name,args)=>{window.calls.push([name,args]);return {error:true}}}}
    })
    for(const file of [result].flat()[0].output){
      if(file.type==='chunk')await page.addScriptTag({content:file.code})
      else if(file.fileName.endsWith('.css'))await page.addStyleTag({content:file.source})
    }
    await page.evaluate(()=>window.renderMode('seller'))
    await page.getByText(/Selling options ·/).click()
    await page.getByText('Save selling options').click()
    await page.getByRole('alert').waitFor()
    await page.getByRole('checkbox').check()
    await page.getByText('Save selling options').click()
    await page.getByRole('dialog').waitFor({state:'hidden'})
    await page.evaluate(()=>window.renderMode('buyer'))
    await page.getByText(/Buy Now · £525/).click()
    await page.getByText('Continue to Stripe').click()
    await page.getByRole('alert').waitFor()
    assert.equal(await page.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth),true)
    assert.deepEqual(await page.evaluate(()=>window.calls.at(-1)[1].body),{id:'listing',action:'start',method:'collection',price:50000})
    await page.evaluate(()=>window.renderMode('hub'))
    await page.getByText('Confirm availability and collect payment').click()
    assert.equal(await page.evaluate(()=>window.calls.filter(([name])=>name==='buy-now').at(-1)[1].body.action),'confirm')
    await page.close()
    console.log('Offline buyer, seller and Hub controls passed at',width)
  }
} finally {await browser.close()}
