// Run after npm run build. Serve the build entirely from disk, with synthetic API responses.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const rules = readFileSync('dist/robots.txt', 'utf8').split(/\r?\n/)
  .filter(line => line.startsWith('Disallow: '))
  .map(line => line.slice(10).trim())
function blocked(path) {
  return rules.some(rule => rule.endsWith('$') ? path === rule.slice(0, -1) : path.startsWith(rule))
}
for (const suffix of ['', '/', '?from=home', '/?step=2']) assert.ok(blocked('/listings/new' + suffix))
for (const slug of ['newcastle', 'new-image-trademill-98fdc355', 'new-equipment']) {
  assert.equal(blocked('/listings/' + slug), false)
}

const origin = 'https://www.equipd.co.uk'
for (const slug of ['hammer-strength', 'cybex', 'waterrower', 'rep']) {
  const html = readFileSync('dist/brands/' + slug + '/index.html', 'utf8')
  assert.deepEqual([...html.matchAll(/rel="canonical" href="([^"]+)"/g)].map(m => m[1]), [origin + '/brands/' + slug])
  assert.ok(html.includes('property="og:url" content="' + origin + '/brands/' + slug + '"'))
}

const browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : 'msedge' })
try {
  const page = await browser.newPage({ serviceWorkers: 'block' })
  page.setDefaultTimeout(8000)
  const local = 'http://127.0.0.1:5174'
  let release
  const gate = new Promise(resolve => { release = resolve })
  const shell = readFileSync('dist/index.html', 'utf8')
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin === local && url.pathname.startsWith('/assets/')) {
      return route.fulfill({ path: 'dist' + url.pathname })
    }
    if (url.origin === local && route.request().isNavigationRequest()) {
      const body = shell.replace(/<link rel="canonical"[^>]*>/, '<link rel="canonical" href="' + origin + url.pathname + '">')
        .replace(/<meta name="robots"[^>]*>/g, '')
        .replace('</head>', '<meta name="robots" content="index, follow"></head>')
      return route.fulfill({ contentType: 'text/html', body })
    }
    if (url.pathname.includes('/rest/v1/')) {
      const slug = url.searchParams.get('slug')?.replace(/^eq\./, '')
      if (url.pathname.endsWith('/listings') && slug) {
        await gate
        if (slug === 'offline') return route.fulfill({ status: 400, json: { message: 'Temporary error' } })
        return route.fulfill({ json: slug === 'missing' ? [] : [{
          slug, id: slug === 'renamed-fixture' ? 'f4f4f4f4-0006-4006-8006-000000000014' : 'listing-' + slug, title: 'Test ' + slug, price_pence: 25000,
          seller_id: 'seller', status: 'active', listing_images: [],
        }] })
      }
      if (url.pathname.endsWith('/equipment_products')) {
        return route.fulfill({ json: ['Hammer Strength', 'Cybex', 'WaterRower', 'REP'].map(brand => ({
          brand, status: 'approved', equipment_type: 'Treadmill', canonical_product_name: brand + ' Demo',
          canonical_product_key: brand.toLowerCase().replace(' ', '-') + '-demo',
        })) })
      }
      return route.fulfill({ json: [] })
    }
    return route.abort()
  })
  const robots = page.locator('meta[name="robots"]')
  async function check(path, directive) {
    await page.waitForFunction(([href, content]) =>
      document.querySelector('link[rel="canonical"]')?.href === href &&
      document.querySelector('meta[name="robots"]')?.content === content, [origin + path, directive])
    assert.equal(await page.locator('link[rel="canonical"]').count(), 1)
    assert.equal(await robots.count(), 1)
  }
  async function navigate(path) {
    await page.evaluate(p => {
      history.pushState({}, '', p)
      dispatchEvent(new PopStateEvent('popstate'))
    }, path)
  }
  await page.goto(local + '/listings/first')
  await page.getByText('Loading listing…', { exact: true }).waitFor()
  assert.equal(await robots.getAttribute('content'), 'index, follow')
  release()
  await page.locator('#root h1').first().waitFor()
  await check('/listings/first', 'index, follow')
  await navigate('/listings/second')
  await check('/listings/second', 'index, follow')
  await navigate('/listings/offline')
  await page.getByText('Listing temporarily unavailable', { exact: true }).waitFor()
  await check('/listings/offline', 'index, follow')
  await navigate('/listings/renamed-fixture')
  await check('/listings/renamed-fixture', 'noindex, follow')
  await navigate('/listings/second')
  await check('/listings/second', 'index, follow')
  await navigate('/listings/missing')
  await check('/listings/missing', 'noindex, follow')
  for (const slug of ['hammer-strength', 'cybex', 'waterrower', 'rep']) {
    await navigate('/brands/' + slug)
    await check('/brands/' + slug, 'index, follow')
    await page.locator('#root .brand-page h1').first().waitFor()
    assert.notEqual(await page.locator('#root .brand-page h1').first().textContent(), 'Brand not found')
  }
  console.log('PASS: robots boundaries, loading, route changes, failed/missing lookups and brand canonicals')
} finally {
  await browser.close()
}
