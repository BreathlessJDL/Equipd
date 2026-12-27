import assert from 'node:assert/strict'
import { build } from 'vite'
import { chromium } from 'playwright-core'

// Bundle only the real review component and a fake Supabase module. No site or API access.
const result = await build({
  configFile: false, envDir: false, publicDir: false, logLevel: 'error',
  build: { write: false, lib: { entry: 'review-fixture', name: 'fixture', formats: ['iife'] } },
  plugins: [{
    name: 'fixture',
    resolveId(id) {
      if (id.endsWith('review-fixture')) return '\0review-fixture'
    },
    transform(_, id) {
      if (id.replaceAll('\\','/').endsWith('/lib/supabase.js')) return 'export const supabase = window.fake'
    },
    load(id) {
      if (id === '\0review-fixture') return `
        import React from 'react'
        import { createRoot } from 'react-dom/client'
        import { MemoryRouter } from 'react-router-dom'
        import Review from '/src/pages/ListingAvailabilityReview.jsx'
        window.React = React
        const item = {id: 'a', slug: 'bike', title: 'Exercise bike', status: 'active', quantity_available: 1}
        const listings = [item, {...item,status:'sold'}, {...item,quantity_reserved:1}, {...item,status:'draft'}]
        createRoot(document.body).render(React.createElement(MemoryRouter, {}, React.createElement(Review, {listings,sellerId:'s'})))
      `
    },
  }],
})
const output = [result].flat()[0].output
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  page.on('pageerror', error => console.error(error.message))
  await page.route('**/*', route => route.abort())
  await page.setContent('<!DOCTYPE html><html><body></body></html>')
  await page.evaluate(() => {
    window.process = { env: { NODE_ENV: 'production' } }
    window.calls = []
    window.fake = {
      from: () => ({ select: () => ({ eq: async () => ({data: []}) }) }),
      rpc: async (...args) => window.calls.push(args) === 1 ? {error: true} : {data: '2026-12-01T12:00:00Z'},
    }
  })
  for (const file of output) {
    if (file.type === 'asset' && file.fileName.endsWith('.css')) await page.addStyleTag({content:file.source})
    if (file.type === 'chunk') await page.addScriptTag({content:file.code})
  }
  const button = page.getByRole('button')
  await button.waitFor({timeout: 4000})
  assert.equal(await button.count(), 1)
  for (const width of [320,390,1280]) {
    await page.setViewportSize({width,height:700})
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),width)
  }
  assert.equal(await page.getByRole('link').getAttribute('href'),'/listings/bike/edit#listing-manage-title')
  await button.click()
  await page.getByText(/Could not confirm/).waitFor({timeout:2000})
  await button.click()
  await page.getByText(/Confirmed 01/).waitFor({timeout:2000})
  assert.deepEqual(await page.evaluate(() => window.calls),Array(2).fill(['confirm_listing_availability',{p_listing_id:'a'}]))
  console.log('Availability UI passed at 320, 390 and 1280px, including error and retry')
} finally {
  await browser.close()
}
