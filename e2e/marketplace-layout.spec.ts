import { test, expect } from '@playwright/test'

// Run against a local Vite server with VITE_SUPABASE_URL=https://fixture.invalid
// and a dummy anon key. No browser traffic leaves the local test fixture.
test.skip(process.env.VITE_SUPABASE_URL !== 'https://fixture.invalid', 'Requires isolated fixture server')
test.use({ serviceWorkers: 'block' })

const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const user = { id: id(1), aud: 'authenticated', email: 'test@example.invalid', user_metadata: {}, app_metadata: {} }
const seller = { id: id(2), username: 'demoseller' }
const item = {
  id: id(3), seller_id: seller.id, title: 'Test treadmill', slug: 'test-treadmill',
  price_pence: 184000, quantity_available: 4, status: 'active', condition: 'like_new',
  collection_available: true, listing_images: [], city: 'London',
}
const messages = Array.from({ length: 30 }, (_, i) => ({
  id: id(i + 100), sender_id: seller.id, conversation_id: id(4),
  body: 'Is this still available for collection on Friday?', message_type: 'text',
  created_at: new Date(Date.now() - (i + 1) * 60000).toISOString(),
}))
const conversation = {
  id: id(4), listing_id: item.id, listing: item, buyer_id: user.id, seller_id: seller.id,
  messages: messages.slice(0, 1), updated_at: messages[0].created_at, created_at: messages[29].created_at,
}

test.beforeEach(async ({ page, baseURL }) => {
  await page.addInitScript(user => {
    localStorage.setItem('sb-fixture-auth-token', JSON.stringify({
      access_token: 'demo', refresh_token: 'fixture', token_type: 'bearer',
      expires_at: Date.now() / 1000 + 3600, user,
    }))
  }, user)
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin === baseURL && request.method() === 'GET') return route.continue()
    if (url.hostname !== 'fixture.invalid') return route.abort()
    const resource = url.pathname.split('/').pop()!
    const offset = Number(url.searchParams.get('offset'))
    const data: Record<string, unknown> = {
      user, profiles: [{ ...user, username: 'tester' }], profiles_public: [seller],
      conversations: [conversation], listings: [item], messages,
      equipment_models: [{ id: id(5), brand: 'Concept2', model: 'Model D', slug: 'old-model' }],
      equipment_products: [{ id: id(6), status: 'approved', brand: 'Life Fitness',
        canonical_product_key: 'life-test', canonical_product_name: 'Test', equipment_type: 'Treadmill' }],
      listings_public_browse: Array.from({ length: 24 }, (_, i) => ({
        ...item, id: id(i + offset + 10), slug: 'item-' + (i + offset),
      })),
      search_listings_with_distance: [item],
    }
    const result = data[resource] ?? []
    const single = request.headers().accept?.includes('pgrst.object')
    return route.fulfill({ json: single && Array.isArray(result) ? result[0] ?? null : result })
  })
  await page.goto('/browse')
  await page.getByRole('button', { name: 'Reject non-essential' }).click()
})

for (const width of [320, 375, 390, 430]) {
  test('Send remains reachable at reduced viewport heights ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.goto('/messages/' + conversation.id)
    const input = page.locator('#message-body')
    const send = page.getByRole('button', { name: 'Send', exact: true })
    for (const lines of [1, 3]) {
      await input.fill(Array(lines).fill('Can I collect on Friday?').join('\n'))
      for (const height of [667, 510, 460, 420, 365, 844]) {
        await page.setViewportSize({ width, height })
        await expect(send).toBeInViewport({ ratio: 1 })
        await expect(input).toBeInViewport({ ratio: 1 })
        await send.click({ trial: true, timeout: 2500 })
        await expect(input).toBeFocused()
      }
    }
  })
}

for (const width of [390, 1440]) {
  test('Browse return, shield and selected totals ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const cards = page.locator('.listing-card--grid')
    await expect(cards).toHaveCount(24)
    await page.getByRole('button', { name: 'Load more' }).click()
    await expect(cards).toHaveCount(48)
    const card = cards.nth(32)
    await card.locator('.listing-card__title-link').click()
    await expect(page).toHaveURL(/listings\/item-32/)
    await page.goBack()
    await expect(cards).toHaveCount(48)
    await expect(card).toBeInViewport()
    await card.getByRole('button', { name: 'Includes Buyer Protection' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(page).toHaveURL(/\/browse$/)
    await page.goto('/listings/test-treadmill')
    const increase = page.getByLabel('Increase selected quantity')
    await increase.click()
    await expect(page.getByLabel('Selected quantity', { exact: true })).toHaveValue('2')
    await increase.click()
    await expect(page.locator('.listing-summary__price-stack')).toContainText('£5,770.00')
  })
}

test('City override, directory and price guide destinations', async ({ page }) => {
  await page.goto('/listings/london?location=Leeds&lat=53.8008&lng=-1.5491&radius=30')
  await expect(page.locator('.location-page__results-title')).toContainText('within 30 miles of Leeds')
  await page.goto('/listings/london')
  await expect(page.locator('.location-page__results-title')).toContainText('in and around London')
  await page.goto('/browse#locations')
  await expect(page.locator('#locations a[href="/listings/leeds"]')).toBeInViewport()
  await page.goto('/price-guide')
  await page.locator('.price-guide-page__card').first().click()
  await expect(page.locator('#valuation-product-search')).toHaveValue('Concept2 Model D')
})

test('GPS override uses the local origin without exposing it in the URL', async ({ page }) => {
  await page.evaluate(() => sessionStorage.setItem('equipd:browse-browser-origin',
    JSON.stringify({ latitude: 53.8008, longitude: -1.5491 })))
  const rpc = page.waitForRequest(r => r.url().endsWith('/rpc/search_listings_with_distance') && r.method() === 'POST')
  await page.goto('/listings/london?location=Current+location&radius=30')
  const params = (await rpc).postDataJSON()
  expect(Object.values(params)).toEqual(expect.arrayContaining([53.8008, -1.5491, 30]))
  await expect(page.locator('.location-page__results-title')).toContainText('within 30 miles of Current location')
  expect(page.url()).not.toMatch(/53\.8008|1\.5491|[?&](lat|lng)=/)
})

test('Unavailable brand hubs open a relevant search', async ({ page }) => {
  await page.goto('/home-strength-equipment')
  const card = page.locator('.commercial-page__brand-card').filter({ hasText: 'Eleiko' })
  await card.click()
  await expect(page).toHaveURL(/browse\?search=Eleiko/)
})

test('A refurbished search can be broadened without losing the other filters', async ({ page }) => {
  await page.route('**/rest/v1/listings_public_browse*', route => route.fulfill({ json: [] }))
  await page.goto('/browse?search=refurbished&rating=home_use')
  await page.getByRole('link', { name: /without the refurbished keyword/ }).click()
  await expect(page).toHaveURL(/browse\?rating=home_use$/)
})
