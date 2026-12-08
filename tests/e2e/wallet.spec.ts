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
    await page.goto('/#wallet')
    const heading = page.getByRole('heading', { name: 'Connect Solana wallet' })
    await expect(heading).toBeVisible()
    expect(calls).toEqual([])
    await page.getByRole('button', { name: 'Connect ' + name }).click()
    await expect(page.getByText(addresses[0].slice(0, 4) + '...' + addresses[0].slice(-4)).first()).toBeVisible()
    await expect(page.getByText('0.03411963')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
    await page.evaluate(() => (window as unknown as { switchTestAccount: () => void }).switchTestAccount())
    await expect(page.getByText(addresses[1].slice(0, 4) + '...' + addresses[1].slice(-4)).first()).toBeVisible()
    await expect(page.getByText('0.03411963')).toHaveCount(0)
    await expect(page.getByText('No xStocks from the issuer registry', { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Disconnect' }).click()
    await expect(page.getByRole('region', { name: 'xStocks holdings' })).toHaveCount(0)
    expect(calls).toEqual(addresses)
    const walletRequests = await page.evaluate(() => (window as unknown as { walletRequestEvents: string[] }).walletRequestEvents)
    expect(walletRequests).toEqual(['connect', 'disconnect'])
    await page.getByRole('button', { name: 'Demo Mode (Simulated)' }).click()
    await expect(page.getByText('DEMO', { exact: true })).toBeVisible()
  })
}

test('Dashboard embeds read-only Live Wallet with xStocks collateral availability separately from Demo Mode', async ({ page }) => {
  await page.addInitScript(({ address }) => {
    const events: string[] = []
    Object.assign(window, { dashWalletEvents: events })
    const account = { address, chains: ['solana:mainnet'], features: [], publicKey: new Uint8Array(32) }
    const wallet = {
      name: 'Phantom', version: '1.0.0', icon: 'data:image/svg+xml;base64,AA==', chains: ['solana:mainnet'],
      accounts: [account],
      features: {
        'standard:connect': { connect: async () => { events.push('connect'); return { accounts: [account] } } },
        'standard:disconnect': { disconnect: async () => { events.push('disconnect') } },
        'solana:signTransaction': { signTransaction: () => events.push('signature') },
      },
    }
    window.addEventListener('wallet-standard:app-ready', event => {
      ;(event as CustomEvent<{ register: (value: typeof wallet) => void }>).detail.register(wallet)
    })
  }, { address: addresses[0] })
  await page.route('**/api/wallet-balances?*', async route => {
    await route.fulfill({ json: {
      address: addresses[0], slot: 478880000, registryDate: '2026-12-08', registrySize: 1520,
      holdings: [
        { mint: 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg', symbol: 'AMZNx', raw: '125000000', amount: '1.25', accounts: 1, frozenAccounts: 0 },
        { mint: addresses[1], symbol: 'SPYx', raw: '3386651', amount: '0.03411963', accounts: 1, frozenAccounts: 0 },
      ],
    } })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#app')
  await page.getByRole('button', { name: 'Connect wallet' }).click()
  await page.getByRole('button', { name: 'Connect Phantom' }).click()
  const holdings = page.getByRole('region', { name: 'xStocks holdings' })
  await expect(holdings).toContainText('AMZNx')
  await expect(holdings).toContainText('1.25')
  await expect(holdings).toContainText('xStock held · Not wired')
  await expect(holdings).toContainText('SPYx')
  await expect(holdings).toContainText('0.03411963')
  await expect(holdings).toContainText('Verified reserve · Read only')
  await expect(page.getByRole('button', { name: 'Copy wallet address' })).toBeVisible()
  await expect(page.getByLabel('Demo Mode boundary')).toContainText('Demo Mode')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Disconnect' }).click()
  await expect(holdings).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { dashWalletEvents: string[] }).dashWalletEvents)).toEqual(['connect', 'disconnect'])
})
