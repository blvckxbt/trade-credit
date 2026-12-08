import { expect, test } from '@playwright/test'

const addresses = ['11111111111111111111111111111111', 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W']

for (const name of ['Phantom', 'Solflare']) {
  test(name + ' authorizes a public account, refreshes on account changes and disconnects without signing', async ({ page }) => {
    await page.addInitScript(({ name, addresses }) => {
      const requestEvents: string[] = []
      const set = Object.assign(window, { walletRequestEvents: requestEvents, switchTestAccount: () => {} })
      const accounts = addresses.map(address => ({
        address, chains: ['solana:mainnet'], features: [], publicKey: new Uint8Array(32),
      }))
      let active = [accounts[0]]
      let listener: ((change: { accounts: typeof active }) => void) | undefined
      set.switchTestAccount = () => {
        active = [accounts[1]]
        listener?.({ accounts: active })
      }
      const wallet = {
        name, version: '1.0.0', icon: 'data:image/svg+xml;base64,AA==', chains: ['solana:mainnet'],
        get accounts() { return active },
        features: {
          'standard:connect': { connect: async () => { requestEvents.push('connect'); return { accounts: active } } },
          'standard:disconnect': { disconnect: async () => { requestEvents.push('disconnect') } },
          'standard:events': { on: (_: string, fn: typeof listener) => { listener = fn; return () => { listener = undefined } } },
          'solana:signTransaction': { signTransaction: () => requestEvents.push('signature') },
          'solana:signAndSendTransaction': { signAndSendTransaction: () => requestEvents.push('submit') },
        },
      }
      window.addEventListener('wallet-standard:app-ready', event => {
        const app = (event as CustomEvent<{ register: (value: typeof wallet) => void }>).detail
        app.register(wallet)
      })
    }, { name, addresses })
    const calls: string[] = []
    await page.route('**/api/wallet-balances?*', async route => {
      expect(route.request().method()).toBe('GET')
      const address = new URL(route.request().url()).searchParams.get('address')!
      calls.push(address)
      await route.fulfill({ json: {
        address, slot: 123, registryDate: '2026-12-08', registrySize: 1520,
        holdings: address === addresses[0] ?
          [{ mint: addresses[1], symbol: 'SPYx', raw: '3386651', amount: '0.03411963', accounts: 1, frozenAccounts: 0 }] : [],
      } })
    })
    await page.setViewportSize({ width: 320, height: 740 })
    await page.goto('/wallet.html')
    const heading = page.getByRole('heading', { name: 'Wallet balances' })
    await expect(heading).toBeVisible()
    expect(calls).toEqual([])
    await page.getByRole('button', { name: 'Connect ' + name }).click()
    await expect(page.getByText(addresses[0], { exact: true })).toBeVisible()
    await expect(page.getByText('0.03411963')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await page.evaluate(() => (window as unknown as { switchTestAccount: () => void }).switchTestAccount())
    await expect(page.getByText(addresses[1], { exact: true })).toBeVisible()
    await expect(page.getByText('0.03411963')).toHaveCount(0)
    await expect(page.getByText('No xStocks from the issuer registry', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Disconnect' }).click()
    await expect(page.getByRole('region', { name: 'xStocks holdings' })).toHaveCount(0)
    expect(calls).toEqual(addresses)
    const walletRequests = await page.evaluate(() => (window as unknown as { walletRequestEvents: string[] }).walletRequestEvents)
    expect(walletRequests).toEqual(['connect', 'disconnect'])
    await page.getByRole('link', { name: 'Demo Mode' }).click()
    await expect(page.getByText('DEMO', { exact: true })).toBeVisible()
  })
}
