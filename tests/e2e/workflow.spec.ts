import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

async function open(page: Page, resume = false) {
  await page.getByRole('button', { name: resume ? 'Review & resume' : 'Review & trade' }).click()
  await page.getByRole('button', { name: 'Trade with stocks' }).click()
}

async function settle(page: Page, action: 'Close & repay' | 'Unwind & repay' = 'Close & repay') {
  await page.getByRole('button', { name: action, exact: true }).click()
  await page.getByRole('button', { name: action.startsWith('Close') ? 'Confirm close & repay' : 'Confirm unwind' }).click()
}

test('1440 desktop profit, repayment and explicit release', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Your stocks/ })).toBeVisible()
  await page.getByRole('link', { name: 'Launch demo' }).click()
  await open(page)
  await expect(page.getByTestId('session-status')).toHaveText('Position open')
  await settle(page)
  await expect(page.getByTestId('repaid')).toHaveText('$1,005.00')
  await expect(page.getByTestId('payout')).toHaveText('$195.00')
  await expect(page.getByTestId('pledged-collateral')).toHaveText('10.00 SPYx')
  await page.getByRole('button', { name: 'Release SPYx', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Release SPYx' }).click()
  await expect(page.getByTestId('pledged-collateral')).toHaveText('0.00 SPYx')
})

test('390 mobile loss runs offline and preserves collateral until manual repayment', async ({ page, context, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const requests: string[] = []
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin === new URL(baseURL ?? 'http://127.0.0.1:4173').origin) return route.continue()
    requests.push(url.href)
    return route.abort()
  })
  await page.goto('/#app')
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
  await context.setOffline(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Loss', exact: true }).click()
  await open(page)
  await settle(page)
  await expect(page.getByTestId('debt-remaining')).toHaveText('$305.00')
  await expect(page.getByTestId('debt-remaining')).toBeInViewport()
  await expect(page.getByText('DEMO', { exact: true })).toBeInViewport()
  await expect(page.getByTestId('pledged-collateral')).toHaveText('10.00 SPYx')
  await expect(page.getByRole('button', { name: 'Release SPYx' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Repay with wallet USDC' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Repay with wallet USDC' }).click()
  await expect(page.getByTestId('debt-remaining')).toHaveText('$0.00')
  expect(requests).toEqual([])
})

test('reload reconciles unknown borrow before resumption', async ({ page }) => {
  await page.goto('/#app')
  await page.getByText('Fill & failure settings').click()
  await page.getByLabel('Next interruption').selectOption('timeout-borrow')
  await open(page)
  await expect(page.getByTestId('session-status')).toHaveText('Reconciliation required')
  await expect(page.getByTestId('outstanding-debt')).toHaveText('$0.00')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Review & resume' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Reconcile session' }).click()
  await expect(page.getByTestId('outstanding-debt')).toHaveText('$1,005.00')
  await open(page, true)
  await page.getByText('Transaction journal').click()
  await expect(page.getByText('Borrow USDC', { exact: true })).toHaveCount(1)
  await expect(page.getByTestId('session-status')).toHaveText('Position open')
})

test('blocks over-limit margin, cancels by keyboard and unwinds no fill', async ({ page }) => {
  await page.goto('/#app')
  await page.getByLabel('Margin amount').fill('1200')
  await expect(page.getByRole('button', { name: 'Review & trade' })).toBeDisabled()
  await page.getByRole('button', { name: 'Max', exact: true }).click()
  await page.getByRole('button', { name: 'Review & trade' }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('outstanding-debt')).toHaveText('$0.00')
  await page.getByText('Fill & failure settings').click()
  await page.getByLabel('Order fill').selectOption('none')
  await open(page)
  await expect(page.getByTestId('session-status')).toHaveText(/No fill/)
  await settle(page, 'Unwind & repay')
  await expect(page.getByTestId('debt-remaining')).toHaveText('$5.00')
})
