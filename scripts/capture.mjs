import { mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const base = process.env.TRADE_CREDIT_URL ?? 'http://127.0.0.1:4173'
const browser = await chromium.launch({ executablePath: process.env.TRADE_CREDIT_CHROME })
const folder = process.env.TRADE_CREDIT_SCREENSHOTS ?? 'artifacts/screenshots'
await mkdir(folder, { recursive: true })

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const save = name => page.screenshot({ path: `${folder}/${name}.png`, animations: 'disabled' })
  const button = name => page.getByRole('button', { name, exact: true })
  await page.goto(base)
  await save('01-landing-desktop')
  await page.getByRole('link', { name: 'Launch demo' }).click()
  await page.getByRole('heading', { name: 'Overview' }).waitFor()
  await save('02-dashboard-desktop')
  await button('Review & trade').click()
  await page.getByRole('dialog').waitFor()
  await save('03-review-desktop')
  await button('Trade with stocks').click()
  await button('Close & repay').click()
  await button('Confirm close & repay').click()
  await page.getByTestId('payout').waitFor()
  await page.locator('#trade-session').evaluate(element => element.scrollIntoView({ block: 'start' }))
  await save('04-profit-settled')

  await button('Reset demo').click()
  await button('Loss').click()
  await button('Review & trade').click()
  await button('Trade with stocks').click()
  await button('Close & repay').click()
  await button('Confirm close & repay').click()
  await button('Repay with wallet USDC').waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#trade-session').evaluate(element => element.scrollIntoView({ block: 'start' }))
  await save('05-residual-debt-mobile')
} finally {
  await browser.close()
}
