import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'

test('production pages disclose demo mode and enforce network boundaries', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('DEMO', { exact: true })).toBeVisible()
  const modes = page.getByLabel('Execution modes')
  await expect(modes).toContainText('Local blockchain test')
  await expect(modes).toContainText('Read-only market snapshot')
  const indexCsp = await page.evaluate(async () => {
    const violation = new Promise<string>(resolve => {
      document.addEventListener('securitypolicyviolation', event => resolve(event.effectiveDirective), { once: true })
    })
    const sameOrigin = await fetch('./index.html').then(response => response.ok)
    const blocked = await fetch('https://example.invalid/rpc').then(() => 'network enabled', () => violation)
    return { sameOrigin, blocked }
  })
  expect(indexCsp).toEqual({ sameOrigin: true, blocked: 'connect-src' })

  await page.goto('/widget.html')
  await expect(page.getByText('DEMO', { exact: true })).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Mainnet snapshot' })).toBeVisible()
  const widgetCsp = await page.evaluate(async () => {
    const violation = new Promise<string>(resolve => {
      document.addEventListener('securitypolicyviolation', event => resolve(event.effectiveDirective), { once: true })
    })
    const request = fetch(new URL('./widget.html', location.href)).then(() => 'network enabled', () => violation)
    return Promise.race([request, new Promise(resolve => setTimeout(() => resolve('no policy event'), 2000))])
  })
  expect(widgetCsp).toBe('connect-src')
})

test('landing and widget fit a 320 pixel viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  for (const route of ['/', '/widget.html']) {
    await page.goto(route)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  }
})

test('wallet tab permits the same-origin balance route and blocks direct RPC', async ({ page }) => {
  await page.goto('/#wallet')
  await expect(page.getByRole('heading', { name: 'Connect Solana wallet' })).toBeVisible()
  const result = await page.evaluate(async () => {
    const violation = new Promise<string>(resolve => {
      document.addEventListener('securitypolicyviolation', event => resolve(event.effectiveDirective), { once: true })
    })
    const sameOrigin = await fetch('./index.html').then(response => response.ok)
    const blocked = await fetch('https://example.invalid/rpc').then(() => 'network enabled', () => violation)
    return { sameOrigin, blocked }
  })
  expect(result).toEqual({ sameOrigin: true, blocked: 'connect-src' })
})

test('technical evidence exposes the recorded workflow and the reviewed JSON download', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/evidence.html')
  await expect(page.getByRole('heading', { name: 'Technical Evidence' })).toBeVisible()
  await expect(page.getByText('762 bytes · 359,412 CU')).toBeVisible()
  await expect(page.getByText('9.988949 USDC repaid · 0.011052 USDC still due')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  const trace = page.getByRole('link', { name: 'Download Kamino and Phoenix JSON' })
  await expect(trace).toHaveAttribute('download', '')
  const href = await trace.getAttribute('href')
  expect(href).toBe('./evidence/litesvm-run.json')
  const response = await page.request.get(new URL(href!, page.url()).href)
  expect(response.ok()).toBe(true)
  const bytes = await response.body()
  expect(createHash('sha256').update(bytes).digest('hex')).toBe('4f3777456b01348e59b4761a5e239f17ef15f18c14d03eb4c3a3ee081b5088a9')
  const { kamino, phoenix } = JSON.parse(bytes.toString())
  expect(kamino.completed && phoenix.completed).toBe(true)
  expect(kamino.events.find((event: { step: string }) => event.step === 'cross-program atomic opening').execution.error).toBeNull()
  expect(phoenix.events.find((event: { step: string }) => event.step === 'closeReduceOnly').execution.error).toBeNull()
})
