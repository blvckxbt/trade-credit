import { expect, test } from '@playwright/test'

test('independent widget runs with its own SDK session', async ({ page }) => {
  await page.goto('/widget.html')
  await expect(page.getByRole('complementary', { name: 'Mainnet snapshot' })).toContainText('73% max LTV')
  if (process.env.TRADE_CREDIT_WIDGET_SCREENSHOT) {
    await page.screenshot({ path: process.env.TRADE_CREDIT_WIDGET_SCREENSHOT })
  }
  const widget = page.getByRole('region', { name: 'Trade Credit widget' })
  await widget.getByRole('button', { name: 'Trade with Stocks', exact: true }).click()
  await widget.getByRole('button', { name: 'Confirm demo action' }).click()
  await expect(widget.getByTestId('widget-debt')).toHaveText('$1,005.00')
  await widget.getByRole('button', { name: 'Close & repay' }).click()
  await widget.getByRole('button', { name: 'Confirm demo action' }).click()
  await expect(widget.getByTestId('widget-payout')).toHaveText('$195.00')
  await widget.getByRole('button', { name: 'Release SPYx' }).click()
  await widget.getByRole('button', { name: 'Confirm demo action' }).click()
  await expect(widget.getByRole('status')).toHaveText('Collateral released.')
  await page.goto('/#app')
  await expect(page.getByTestId('outstanding-debt')).toHaveText('$0.00')
})
