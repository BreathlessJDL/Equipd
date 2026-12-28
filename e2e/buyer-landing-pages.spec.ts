import { expect, test } from '@playwright/test'

for (const width of [320, 390, 768, 1440]) {
  test('buyer shortcuts and commercial search at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 })
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.hostname === '127.0.0.1') return route.continue()
      if (url.pathname.includes('/rest/v1/')) return route.fulfill({ json: [] })
      return route.abort()
    })
    await page.goto('/buy-used-gym-equipment')
    const shortcuts = page.getByRole('navigation', { name: 'Shop by category' })
    await expect(shortcuts.getByRole('link')).toHaveCount(10)
    const icons = shortcuts.locator('img')
    await expect(icons).toHaveCount(6)
    await expect.poll(() => icons.evaluateAll(images => images.every(image =>
      image instanceof HTMLImageElement && image.naturalWidth > 0))).toBe(true)
    await expect(page.locator('h1')).toHaveText('Used Gym Equipment for Sale')
    await expect(shortcuts.getByText('Leeds')).toHaveAttribute('href', '/listings/leeds')
    await expect(shortcuts.getByText('Shop near you')).toHaveAttribute('href', '#buy-locations-heading')
    expect(await shortcuts.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await shortcuts.getByText('Commercial equipment', { exact: true }).click()
    await expect(page.locator('h1')).toHaveText('Used Commercial Gym Equipment for Sale')
    const search = page.getByRole('searchbox', { name: 'Search commercial listings' })
    const hero = page.locator('.commercial-page__hero')
    await expect(hero.getByRole('button')).toHaveCount(1)
    await expect(hero.getByText('Browse commercial', { exact: true })).toHaveAttribute('href', '/browse?rating=full_commercial')
    await expect(hero.getByText('All used equipment')).toHaveAttribute('href', '/buy-used-gym-equipment')
    await search.fill('Life Fitness')
    expect(await page.locator('.commercial-search').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await search.press('Enter')
    await expect(page).toHaveURL(/\/browse\?search=Life\+Fitness&rating=full_commercial/)
  })
}
