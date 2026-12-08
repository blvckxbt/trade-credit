import { getWallets } from '@wallet-standard/app'
import { useEffect, useState } from 'react'
import type { Portfolio } from './types.ts'

export type StandardWallet = ReturnType<ReturnType<typeof getWallets>['get']>[number]
export type StandardAccount = StandardWallet['accounts'][number]
type Connect = { connect: () => Promise<{ accounts: readonly StandardAccount[] }> }
type Disconnect = { disconnect: () => Promise<void> }
type WalletEvents = { on: (event: 'change', onChange: (change: { accounts?: readonly StandardAccount[] }) => void) => () => void }

export const walletProviders = ['Phantom', 'Solflare'] as const
const chain = 'solana:mainnet'
const mainnetAccounts = (accounts: readonly StandardAccount[]) => accounts.filter(account => account.chains.includes(chain))

function walletsForMainnet() {
  return getWallets().get().filter(wallet => wallet.chains.includes(chain) &&
    walletProviders.some(name => wallet.name === name) && 'standard:connect' in wallet.features)
}

export function useWalletPortfolio() {
  const [discovered, setDiscovered] = useState(walletsForMainnet)
  const [wallet, setWallet] = useState<StandardWallet>()
  const [accounts, setAccounts] = useState<StandardAccount[]>([])
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState('')
  const [walletError, setWalletError] = useState('')
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ address: string; revision: number; portfolio?: Portfolio }>()
  const address = accounts.some(account => account.address === selected) ? selected : accounts[0]?.address

  useEffect(() => {
    const registry = getWallets()
    const update = () => setDiscovered(walletsForMainnet())
    const register = registry.on('register', update)
    const unregister = registry.on('unregister', () => {
      update()
      if (wallet && !registry.get().includes(wallet)) {
        setWallet(undefined); setAccounts([]); setSelected(''); setResult(undefined)
      }
    })
    update()
    return () => { register(); unregister() }
  }, [wallet])

  useEffect(() => {
    const events = wallet?.features['standard:events'] as WalletEvents | undefined
    return events?.on('change', change => {
      if (change.accounts) { setAccounts(mainnetAccounts(change.accounts)); setRevision(current => current + 1) }
    })
  }, [wallet])

  useEffect(() => {
    if (!address) return
    const controller = new AbortController()
    const query = new URLSearchParams({ address })
    void fetch('/api/wallet-balances?' + query, {
      signal: controller.signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    }).then(async response => {
      if (!response.ok) throw new Error('RPC unavailable')
      const portfolio = await response.json() as Portfolio
      if (portfolio.address !== address || !Array.isArray(portfolio.holdings)) throw new Error('Invalid response')
      if (!controller.signal.aborted) setResult({ address, revision, portfolio })
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ address, revision })
    })
    return () => controller.abort()
  }, [address, revision])

  async function connect(candidate: StandardWallet) {
    setBusy(candidate.name); setWalletError('')
    try {
      const response = await (candidate.features['standard:connect'] as Connect).connect()
      if (!getWallets().get().includes(candidate)) throw new Error('Wallet was removed')
      const authorized = mainnetAccounts(response.accounts)
      if (!authorized.length) { setWalletError('The wallet did not return an authorized Solana mainnet account.'); return }
      setSelected(''); setAccounts(authorized); setWallet(candidate)
    } catch {
      setWalletError('Wallet connection did not complete. Unlock the wallet and approve the connection to retry.')
    } finally { setBusy('') }
  }

  async function disconnect() {
    setBusy('Disconnecting'); setWalletError('')
    const feature = wallet?.features['standard:disconnect'] as Disconnect | undefined
    setWallet(undefined); setAccounts([]); setSelected(''); setResult(undefined)
    try { await feature?.disconnect() }
    catch { setWalletError('The app disconnected. You can remove this site in your wallet settings.') }
    finally { setBusy('') }
  }

  function selectAccount(nextAddress: string) { setRevision(current => current + 1); setSelected(nextAddress) }
  function refresh() { setRevision(current => current + 1) }

  const current = result?.address === address && result?.revision === revision ? result : undefined
  return {
    discovered, wallet, accounts, address, busy, walletError, current,
    portfolio: current?.portfolio, failed: Boolean(current && !current.portfolio),
    connect, disconnect, selectAccount, refresh,
  }
}
