import { getWallets } from '@wallet-standard/app'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Brand } from '../brand.tsx'
import type { Portfolio } from './types.ts'
import '../styles.css'

type Wallet = ReturnType<ReturnType<typeof getWallets>['get']>[number]
type Account = Wallet['accounts'][number]
type Connect = { connect: () => Promise<{ accounts: readonly Account[] }> }
type Disconnect = { disconnect: () => Promise<void> }
type WalletEvents = { on: (event: 'change', onChange: (change: { accounts?: readonly Account[] }) => void) => () => void }
const providers = ['Phantom', 'Solflare'] as const
const chain = 'solana:mainnet'
const mainnetAccounts = (accounts: readonly Account[]) => accounts.filter(account => account.chains.includes(chain))

function walletsForMainnet() {
  return getWallets().get().filter(wallet => wallet.chains.includes(chain) &&
    providers.some(name => wallet.name === name) && 'standard:connect' in wallet.features)
}

function WalletPage() {
  const [discovered, setDiscovered] = useState(walletsForMainnet)
  const [wallet, setWallet] = useState<Wallet>()
  const [accounts, setAccounts] = useState<Account[]>([])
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
        setWallet(undefined)
        setAccounts([])
        setSelected('')
        setResult(undefined)
      }
    })
    update()
    return () => { register(); unregister() }
  }, [wallet])

  useEffect(() => {
    const events = wallet?.features['standard:events'] as WalletEvents | undefined
    return events?.on('change', change => {
      if (change.accounts) {
        setAccounts(mainnetAccounts(change.accounts))
        setRevision(current => current + 1)
      }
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

  async function connect(candidate: Wallet) {
    setBusy(candidate.name)
    setWalletError('')
    try {
      const connect = candidate.features['standard:connect'] as Connect
      const response = await connect.connect()
      if (!getWallets().get().includes(candidate)) throw new Error('Wallet was removed')
      const authorized = mainnetAccounts(response.accounts)
      if (!authorized.length) {
        setWalletError('The wallet did not return an authorized Solana mainnet account.')
        return
      }
      setSelected('')
      setAccounts(authorized)
      setWallet(candidate)
    } catch {
      setWalletError('Wallet connection did not complete. Unlock the wallet and approve the connection to retry.')
    } finally { setBusy('') }
  }

  async function disconnect() {
    setBusy('Disconnecting')
    setWalletError('')
    const feature = wallet?.features['standard:disconnect'] as Disconnect | undefined
    setWallet(undefined)
    setAccounts([])
    setSelected('')
    setResult(undefined)
    try { await feature?.disconnect() }
    catch { setWalletError('The app disconnected. You can remove this site in your wallet settings.') }
    finally { setBusy('') }
  }

  const current = result?.address === address && result?.revision === revision ? result : undefined
  const portfolio = current?.portfolio
  const failed = Boolean(current && !portfolio)

  return <>
    <header className="site-header"><div className="shell header-inner">
      <Brand href="./index.html" />
      <div className="header-actions"><a className="button button-outline small" href="./index.html#app">Demo Mode</a></div>
    </div></header>
    <main className="shell dashboard wallet-page">
      <div className="dashboard-heading">
        <div><p className="eyebrow">Live Wallet · Solana mainnet · Read only</p><h1>Wallet balances</h1>
          <p>Connect Phantom or Solflare to view xStocks held at your public address.</p></div>
      </div>
      <section className="panel product-panel">
        <h2>{wallet ? wallet.name : 'Connect a Solana wallet'}</h2>
        <p className="panel-note">The app sends your public address to its balance endpoint. Connecting requires no signature.</p>
        {!wallet && <>
          <div className="hero-actions">{providers.map(name => {
            const candidate = discovered.find(item => item.name === name)
            return candidate ? <button className="button button-primary" key={name} disabled={Boolean(busy)}
              onClick={() => void connect(candidate)}>{busy === name ? 'Connecting…' : 'Connect ' + name}</button>
              : <span className="chip" key={name}>{name} not detected</span>
          })}</div>
          {discovered.length === 0 && <p className="panel-note">Open this page in a browser with the Phantom or Solflare extension enabled.</p>}
        </>}
        {wallet && <>
          {accounts.length > 1 && <label className="wallet-account">Authorized account
            <select value={address} onChange={event => {
              setRevision(current => current + 1)
              setSelected(event.target.value)
            }}>
              {accounts.map(account => <option key={account.address} value={account.address}>{account.label ?? account.address}</option>)}
            </select>
          </label>}
          {address ? <p className="wallet-address">{address}</p> :
            <p role="status">No authorized mainnet account is available. Switch to a Solana account or reconnect.</p>}
          <div className="hero-actions">
            {address && <button className="button button-outline" disabled={!current}
              onClick={() => setRevision(value => value + 1)}>Refresh balances</button>}
            <button className="button button-outline" onClick={() => void disconnect()}>Disconnect</button>
          </div>
        </>}
        {walletError && <p role="alert">{walletError}</p>}
      </section>
      {address && <section className="panel product-panel wallet-holdings" aria-label="xStocks holdings">
        <h2>xStocks holdings</h2>
        {failed && <p role="alert">Could not verify balances on Solana mainnet. Retry with Refresh balances.</p>}
        {!current && <p role="status">Reading finalized token accounts…</p>}
        {portfolio && <>
          {portfolio.holdings.length ? <dl className="rows">{portfolio.holdings.map(token => <div key={token.mint}>
            <dt title={token.mint}>{token.symbol}{token.frozenAccounts ? ' · Includes frozen accounts' : ''}</dt>
            <dd title={token.raw + ' base units across ' + token.accounts + ' token account(s)'}>{token.amount}</dd>
          </div>)}</dl> : <p>No xStocks from the issuer registry were found at this address.</p>}
          <p className="panel-note">Finalized slot {portfolio.slot.toLocaleString('en-US')} · {portfolio.registrySize} issuer mints checked · Registry dated {portfolio.registryDate}</p>
        </>}
      </section>}
    </main>
  </>
}

createRoot(document.getElementById('wallet-root')!).render(<WalletPage />)
