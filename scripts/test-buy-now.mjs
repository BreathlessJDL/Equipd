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
    transform(code,id){
      if(id.endsWith('/lib/profiles.js'))return code
        .replace('export async function isUsernameAvailable(', 'export const isUsernameAvailable=async()=>({available:true}); async function unusedAvailability(')
        .replace('export async function supportsUsername()', 'export const supportsUsername=async()=>false; async function unusedSupport()')
        .replace('export async function fetchProfile(', "export const fetchProfile=async()=>({data:{id:'seller',display_name:'Sample seller',stripe_onboarding_complete:false}}); async function unusedProfile(")
      if(id.endsWith('/lib/stripe-api.js'))return code
        .replace('export async function syncStripeConnectStatus()', "export const syncStripeConnectStatus=async()=>{window.calls.push(['sync']);return {data:{stripe_onboarding_complete:window.complete}}}; async function unusedSync()")
        .replace('export async function startStripeConnectOnboarding()', "export const startStripeConnectOnboarding=async()=>{window.calls.push(['onboard']);return {error:new Error('offline')}}; async function unusedStart()")
      if(id.includes('/hooks/useCookieConsent.'))return 'export const useCookieConsent=()=>({})'
      if(id.endsWith('/settings/DeleteAccountSection.jsx')||id.endsWith('/listing/ListingLocationAutocomplete.jsx'))return 'export default function Stub(){return null}'
      if(id.endsWith('useAuth.jsx'))return "export const useAuth=()=>({user:{id:'seller'}})"
      if(id.endsWith('useAuthModal.jsx'))return "export const useAuthModal=()=>({})"
      if(id.endsWith('/lib/listings.js'))return code.replace('export async function fetchMyListings(', 'export const fetchMyListings=async()=>({data:window.items}); async function unusedListings(')
      if(id.replaceAll('\\','/').endsWith('/lib/supabase.js')) return 'export const supabase=window.fake; export const isSupabaseConfigured=true'},
    load(id){if(id==='\0fixture')return `
      import React from 'react'
      import {createRoot} from 'react-dom/client'
      import {MemoryRouter} from 'react-router-dom'
      import '/src/styles/global.css'
      import Signup from '/src/pages/SignupPage.jsx'
      import Settings from '/src/pages/SettingsPage.jsx'
      import {StripeConnectOnboardingProvider} from '/src/hooks/useStripeConnectOnboarding.jsx'
      import MyListings from '/src/pages/MyListingsPage.jsx'
      import Share from '/src/components/WebsiteListingShare.jsx'
      import '/src/components/lens/Lens.css'
      import '/src/components/lens/ListingReview.css'
      import ListingSaleMode from '/src/components/listing/ListingSaleMode.jsx'
      import {publicationState} from '/src/lib/publishSellingMode.js'
      import StripeModal from '/src/components/settings/StripeOnboardingModal.jsx'
      import {BuyNow, BuyNowHub, BuyNowAnnouncement, PublishedPayoutPrompt} from '/src/components/BuyNow.jsx'
      import '/src/components/ListingDetail.css'
      window.React=React
      const item={id:'listing',status:'active',quantity_total:1,title:'Test treadmill',price_pence:50000,collection_available:true,courier_available:false}
      window.items=[{...item,slug:'sample',seller_id:'seller',condition:'good',quantity_available:1,location:'Leeds',listing_images:window.images||[],primary_image_url:window.images?.[0]?.url},{...item,title:'Draft treadmill',slug:'draft',id:'draft',status:'draft',seller_id:'seller'}]
      const root=createRoot(document.getElementById('app'))
      function SaleFixture({qty}) {
        const [selected,setSelected]=React.useState(false)
        return React.createElement('form',{className:'lens lens-review',style:{width:'100%',padding:'12px'}},
          React.createElement(ListingSaleMode,{sellerId:'seller',quantity:qty,selected,onChange:setSelected}))
      }
      window.saleTest=(qty,ready)=>{
        window.fake.from=()=>({select:()=>({eq:()=>({single:async()=>({data:{stripe_onboarding_complete:ready}})})})})
        root.render(React.createElement(SaleFixture,{key:qty+':'+ready,qty}))
      }
      window.testPublication=enabled=>publicationState(window.items[0],enabled)
      window.renderSettings=(path,complete)=>{
        window.complete=complete
        root.render(React.createElement(MemoryRouter,{key:path+complete, initialEntries:[path]},
          React.createElement(StripeConnectOnboardingProvider,{},React.createElement(Settings))))
      }
      window.renderMode=mode=>root.render(React.createElement(MemoryRouter,{},mode==='list' ? React.createElement(MyListings) : mode==='post' ? React.createElement(Share,{listing:window.items[0],published:true,dismiss:()=>{}}) : mode==='stripe' ? React.createElement(StripeModal,{open:true,onContinue:()=>window.calls.push(['stripe']),onClose:()=>window.renderMode('seller')})
        : mode==='signup' ? React.createElement(Signup)
        : mode==='promo' ? React.createElement(BuyNowAnnouncement,{listings:[item]})
        : mode==='published' ? React.createElement(PublishedPayoutPrompt,{listing:item})
        : mode==='hub'
        ? React.createElement(BuyNowHub)
        : React.createElement(BuyNow,{key:mode,listing:item,owner:mode!=='buyer',manage:mode==='manage',requireAuth:()=>true})))
    `}
  }]
})
const browser=await chromium.launch({channel:'chrome'})
try{
  for(const width of [320,375,390,430,768,1280]){
    const page=await browser.newPage({viewport:{width,height:700}})
    page.setDefaultTimeout(3500)
    page.on('pageerror',e=>console.error(e.message))
    await page.route('**/*',r=>r.abort())
    await page.setContent('<!DOCTYPE html><div id="app" class="listing-summary__actions"></div>')
    await page.evaluate(()=>{
      window.process={env:{NODE_ENV:'production'}}
      window.calls=[]
      window.fake={auth:{signUp:async input=>{
        window.signupData=input.options.data
        return {data:{session:null}}
      }},rpc:async(name,args)=>{
        if(name==='validate_signup_password')return {data:{valid:true}}
        if(name==='my_buy_now_announcement')return {data:{listing_id:'listing',ready:!window.statusOverride}}
        if(name==='seller_update_state')return {data:{enabled:!window.blocked && !!window.optedIn,blocked:!!window.blocked}}
        if(name==='set_my_seller_updates'){
          if(window.failUpdate)return {error:true}
          return {data:window.optedIn=args.p_enabled}
        }
        window.calls.push([name,args])
        if(name==='my_buy_now')return {data:[{id:'test',side:'seller',title:'Test treadmill',price_pence:50000,seller_fee:1000,method:'collection',state:'authorised',deadline:new Date(Date.now()+86400000).toISOString()}]}
        if(window.statusOverride)return {data:window.statusOverride}
        return {data:{available:true,eligible:true,onboarded:true,strikes:0}}
      },functions:{invoke:async(name,args)=>{window.calls.push([name,args]);return {error:true}}}}
    })
    for(const file of [result].flat()[0].output){
      if(file.type==='chunk')await page.addScriptTag({content:file.code})
      else if(file.fileName.endsWith('.css'))await page.addStyleTag({content:file.source})
    }
    await page.evaluate(()=>{document.querySelector('#app').className='';window.saleTest(1,false)})
    await page.getByText(/Set up Stripe payouts/).waitFor()
    assert(await page.locator('input[name=saleMode]').last().isDisabled())
    await page.evaluate(()=>window.saleTest(2,true))
    await page.getByText(/single items only/).waitFor()
    assert(await page.locator('input[name=saleMode]').last().isDisabled())
    await page.evaluate(()=>window.saleTest(1,true))
    await page.getByText(/Buyers can order at/).waitFor()
    assert(await page.locator('input[name=saleMode]').first().isChecked())
    await page.locator('input[name=saleMode]').last().check()
    assert.equal(await page.locator('form').evaluate(f=>f.checkValidity()),false)
    await page.getByRole('checkbox').check()
    assert(await page.locator('form').evaluate(f=>f.checkValidity()))
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert.deepEqual(await page.evaluate(()=>window.testPublication(false)),{publishedListing:'sample'})
    assert.equal(await page.evaluate(()=>window.calls.length),0)
    assert.deepEqual(await page.evaluate(()=>window.testPublication(true)),{publishedListing:'sample'})
    assert.deepEqual(await page.evaluate(()=>window.calls.pop()),['set_buy_now',{p_listing:'listing',p_enable:true,p_price:50000}])
    assert.deepEqual(await page.evaluate(async()=>{
      const orig=window.fake.rpc
      window.fake.rpc=async()=>{throw Error('offline')}
      const state=await window.testPublication(true)
      window.fake.rpc=orig
      return state
    }),{checkBuyNow:'sample'})
    await page.evaluate(()=>{document.querySelector('#app').className='listing-summary__actions';window.renderMode('list')})
    await page.getByText('Buy Now options').waitFor()
    assert.equal(await page.locator('.bn-manage').count(),1)
    await page.getByText('Find selling options').click()
    assert(await page.locator('.bn-manage').evaluate(el=>el===document.activeElement))
    await page.getByLabel('Dismiss Buy Now announcement').click()
    assert.equal(await page.locator('.bn-announcement').count(),0)
    await page.evaluate(()=>window.renderMode('promo'))
    assert.equal(await page.getByRole('link',{name:'Review my listings'}).getAttribute('href'),'/my-listings')
    assert.equal(await page.evaluate(()=>window.calls.length),0)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.evaluate(()=>window.renderMode('manage'))
    await page.getByText('Buy Now options').waitFor()
    assert.equal(await page.evaluate(()=>window.calls.length),0)
    await page.evaluate(()=>{window.statusOverride={eligible:false,onboarded:false,strikes:0,available:false}})
    await page.getByText('Buy Now options').click()
    assert.equal(await page.getByRole('link').getAttribute('href'),'/settings?stripeSetup=1')
    assert(await page.getByRole('radio').last().isDisabled())
    await page.keyboard.press('Escape')
    for(const mode of ['promo','published']){
      await page.evaluate(m=>window.renderMode(m),mode)
      assert.equal(await page.getByRole('link').getAttribute('href'),'/settings?stripeSetup=1')
    }
    await page.evaluate(()=>window.renderMode('post'))
    await page.getByText('Your listing is live!').waitFor()
    await page.locator('.bn-prompt a').waitFor()
    assert.equal(await page.locator('dialog[open]').count(),1)
    await page.evaluate(()=>window.renderMode('stripe'))
    await page.getByText('Continue to Stripe').click()
    assert.equal(await page.evaluate(()=>window.calls.at(-1)[0]),'stripe')
    await page.evaluate(()=>{window.statusOverride=null;window.renderMode('seller')})
    await page.getByText(/Selling options ·/).click()
    await page.getByText('Save selling options').click()
    await page.getByRole('alert').waitFor()
    await page.getByRole('checkbox').check()
    await page.getByText('Save selling options').click()
    await page.getByRole('dialog').waitFor({state:'hidden'})
    assert.deepEqual(await page.evaluate(()=>window.calls.at(-1)),['set_buy_now',{p_listing:'listing',p_enable:true,p_price:50000}])
    await page.evaluate(()=>window.renderMode('manage'))
    await page.getByText('Buy Now options').click()
    await page.getByText('Offers only').click()
    await page.getByText('Save selling options').click()
    await page.getByText('Buy Now options · Off').waitFor()
    assert.equal(await page.evaluate(()=>window.calls.at(-1)[1].p_enable),false)
    await page.evaluate(()=>window.renderMode('buyer'))
    await page.getByText(/Buy Now · £525/).click()
    await page.getByText('Continue to Stripe').click()
    await page.getByRole('alert').waitFor()
    assert.equal(await page.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth),true)
    assert.deepEqual(await page.evaluate(()=>window.calls.at(-1)[1].body),{id:'listing',action:'start',method:'collection',price:50000})
    await page.evaluate(()=>window.renderMode('hub'))
    await page.getByText(/Unavailable · cancel/).click()
    await page.getByText('Keep order').click()
    assert.equal(await page.evaluate(()=>window.calls.some(([,arg])=>arg?.body?.action==='decline')),false)
    await page.getByText('Confirm availability and collect payment').click()
    assert.equal(await page.evaluate(()=>window.calls.filter(([name])=>name==='buy-now').at(-1)[1].body.action),'confirm')
    await page.getByText(/Unavailable · cancel/).click()
    await page.getByText('Cancel order and archive listing').click()
    assert.equal(await page.evaluate(()=>window.calls.filter(([name])=>name==='buy-now').at(-1)[1].body.action),'decline')
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.evaluate(()=>window.renderSettings('/settings?stripeSetup=1',false))
    await page.getByRole('dialog').getByText('Continue to Stripe').click()
    await page.getByRole('dialog').getByRole('alert').waitFor()
    assert.equal(await page.evaluate(()=>window.calls.at(-1)[0]),'onboard')
    await page.evaluate(()=>window.renderSettings('/settings?stripe=return',true))
    await page.getByText(/Choose selling options in My Listings/).waitFor()
    assert.equal(await page.evaluate(()=>window.calls.filter(([name])=>name==='sync').length),1)
    await page.evaluate(()=>window.renderSettings('/settings?stripe=return',false))
    await page.getByText('Review payout setup').waitFor()
    assert.equal(await page.getByText(/Choose selling options in My Listings/).count(),0)
    const pref=page.locator('.seller-choice input')
    assert.equal(await pref.isChecked(),false)
    await pref.check()
    await page.getByText('Saved · Updates on').waitFor()
    await page.evaluate(()=>window.renderSettings('/settings',true))
    await page.getByText('Changes save automatically.').waitFor()
    assert(await pref.isChecked())
    await page.evaluate(()=>{window.blocked=true;window.dispatchEvent(new Event('focus'))})
    await page.getByText(/Unsubscribed by email/).waitFor()
    assert(await pref.isDisabled())
    assert.equal(await pref.isChecked(),false)
    await page.evaluate(()=>{window.blocked=false;window.dispatchEvent(new Event('focus'))})
    await page.waitForFunction(()=>!document.querySelector('.seller-choice input').disabled)
    await pref.uncheck()
    await page.getByText('Saved · Updates off').waitFor()
    await page.evaluate(()=>window.failUpdate=true)
    await pref.click()
    await page.getByText('Check again').click()
    assert.equal(await pref.isChecked(),false)
    await page.evaluate(()=>window.renderMode('signup'))
    await page.getByText('Optional. Unsubscribe at any time.').waitFor()
    assert.equal(await pref.isChecked(),false)
    await pref.check()
    assert(await pref.isChecked())
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    for(const optIn of [true,false]){
      if(!optIn){
        await page.evaluate(()=>window.renderMode('promo'))
        await page.locator('.bn-announcement').waitFor()
        await page.evaluate(()=>{window.signupData=null;window.renderMode('signup')})
      }
      await page.locator('#signup-username').fill('sampleuser')
      await page.locator('#signup-email').fill('sample@example.test')
      await page.locator('#signup-password').fill('Example1!')
      await page.locator('.auth-form__button[type=submit]').click()
      await page.waitForFunction(()=>window.signupData!=null)
      assert.deepEqual(await page.evaluate(()=>window.signupData),optIn
        ? {username:'sampleuser',seller_updates:'seller_updates_v1'} : {username:'sampleuser'})
    }
    await page.close()
    console.log('Offline buyer, seller and Hub controls passed at',width)
  }
} finally {await browser.close()}
