import { expect, test } from '@playwright/test'

test('both production pages disclose demo mode and deny network connections', async ({ page }) => {
  for (const route of ['/', '/widget.html']) {
    await page.goto(route)
    await expect(page.getByText('DEMO', { exact: true })).toBeVisible()
    if (route === '/') {
      const modes = page.getByLabel('Execution modes')
      await expect(modes).toContainText('Local blockchain test')
      await expect(modes).toContainText('Read-only market snapshot')
    } else await expect(page.getByRole('complementary', { name: 'Mainnet snapshot' })).toBeVisible()
    const result = await page.evaluate(async () => {
      const violation = new Promise<string>(resolve => {
        document.addEventListener('securitypolicyviolation', event => resolve(event.effectiveDirective), { once: true })
      })
      const request = fetch(new URL('./index.html', location.href)).then(() => 'network enabled', () => violation)
      return Promise.race([request, new Promise(resolve => setTimeout(() => resolve('no policy event'), 2000))])
    })
    expect(result).toBe('connect-src')
  }
})

test('landing and widget fit a 320 pixel viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  for (const route of ['/', '/widget.html']) {
    await page.goto(route)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  }
})

test('wallet permits the same-origin balance route and blocks direct RPC', async ({ page }) => {
  await page.goto('/wallet.html')
  await expect(page.getByRole('heading', { name: 'Wallet balances' })).toBeVisible()
  const result = await page.evaluate(async () => {
    const violation = new Promise<string>(resolve => {
      document.addEventListener('securitypolicyviolation', event => resolve(event.effectiveDirective), { once: true })
    })
    const sameOrigin = await fetch('/wallet.html').then(response => response.ok)
    const blocked = await fetch('https://example.invalid/rpc').then(() => 'network enabled', () => violation)
    return { sameOrigin, blocked }
  })
  expect(result).toEqual({ sameOrigin: true, blocked: 'connect-src' })
})
