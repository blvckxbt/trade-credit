import { useState } from 'react'
import { Check, ChevronDown, Copy, RefreshCw, Wallet, X } from 'lucide-react'
import { collateralAvailability, summarizeCollateral } from './collateral.ts'
import { walletProviders } from './useWalletPortfolio.ts'
import type { WalletPortfolioState } from './WalletPanel.tsx'

export function shortAddress(value: string) {
  return value.length > 12 ? value.slice(0, 4) + '...' + value.slice(-4) : value
}

export function HeaderWallet({ state }: { state: WalletPortfolioState }) {
  const {
    discovered, wallet, accounts, address, busy, walletError, current, portfolio, failed,
    connect, disconnect, selectAccount, refresh,
  } = state
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const summary = portfolio ? summarizeCollateral(portfolio.holdings) : null

  async function copyAddress() {
    if (!address) return
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch { /* ignore clipboard errors in restricted contexts */ }
  }

  async function handleConnect(candidate: (typeof discovered)[number]) {
    await connect(candidate)
    setOpen(true)
  }

  return <div className="header-wallet-wrap" data-testid="header-wallet">
    {wallet && address ? <div className="header-wallet-pill">
      <button type="button" className="header-wallet-trigger" aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <span className="status-dot" />
        <span className="mono-addr" title={address}>{shortAddress(address)}</span>
        <ChevronDown size={14} />
      </button>
      <button type="button" className="header-wallet-copy" aria-label="Copy wallet address" title="Copy full address" onClick={() => void copyAddress()}>
        {copied ? <Check size={13} /> : <Copy size={13} />}
      </button>
    </div> : (
      <button type="button" className="button button-outline small" aria-expanded={open} onClick={() => setOpen(v => !v)}>
        <Wallet size={14} /> {busy ? 'Connecting...' : 'Connect wallet'}
      </button>
    )}

    {open && <section className="wallet-popover panel" aria-label={address ? 'xStocks holdings' : 'Connect Solana wallet'}>
      <div className="wallet-popover-head">
        <div>
          <p className="eyebrow">Live Wallet · Solana mainnet · Read only</p>
          <h3>{wallet ? wallet.name + ' portfolio' : 'Connect a Solana wallet'}</h3>
        </div>
        <button type="button" className="icon-button" aria-label="Close wallet panel" onClick={() => setOpen(false)}><X size={16} /></button>
      </div>
      {!wallet && <>
        <p className="panel-note">Read actual xStocks held at your public address. No signature required; separate from Demo and Sandbox funds.</p>
        <div className="wallet-popover-actions">{walletProviders.map(name => {
          const candidate = discovered.find(item => item.name === name)
          return candidate ? <button type="button" className="button button-primary small" key={name} disabled={Boolean(busy)}
            onClick={() => void handleConnect(candidate)}>{busy === name ? 'Connecting...' : 'Connect ' + name}</button>
            : <span className="chip" key={name}>{name} not detected</span>
        })}</div>
        {discovered.length === 0 && <p className="panel-note">Enable the Phantom or Solflare extension in this browser.</p>}
      </>}
      {wallet && <>
        {accounts.length > 1 && <label className="wallet-account">Authorized account
          <select value={address} onChange={e => selectAccount(e.target.value)}>
            {accounts.map(a => <option key={a.address} value={a.address}>{a.label ?? shortAddress(a.address)}</option>)}
          </select>
        </label>}
        {address ? <div className="wallet-addr-row">
          <code className="wallet-address" title={address}>{shortAddress(address)}</code>
          <button type="button" className="button button-quiet small" onClick={() => void copyAddress()}>{copied ? 'Copied' : 'Copy'}</button>
        </div> : <p role="status" className="panel-note">No authorized mainnet account available.</p>}
        {address && <>
          {failed && <p role="alert" className="alert-box">Could not verify balances on Solana mainnet. Retry with Refresh.</p>}
          {!current && <p role="status" className="panel-note">Reading finalized token accounts...</p>}
          {portfolio && <>
            <div className="wallet-summary-line">
              <span>{summary?.total ?? 0} xStock{summary?.total === 1 ? '' : 's'} held</span>
              <span>Slot {portfolio.slot.toLocaleString('en-US')}</span>
            </div>
            {portfolio.holdings.length ? <ul className="wallet-holdings-list compact">{portfolio.holdings.map(token => {
              const status = collateralAvailability(token)
              return <li className="wallet-holding-row" key={token.mint}>
                <div className="wallet-holding-head">
                  <strong title={token.mint}>{token.symbol}</strong>
                  <span className="wallet-holding-qty">{token.amount}</span>
                  <span className={'eligibility-badge ' + status.tone}>{status.badge}</span>
                </div>
                <p className="wallet-holding-detail">{status.detail}</p>
              </li>
            })}</ul> : <p className="panel-note">No xStocks from the issuer registry found at this address.</p>}
            <p className="panel-note">Read only ({portfolio.registrySize} mints). Separate from Demo and Sandbox balances; mainnet deposit not enabled.</p>
          </>}
        </>}
        <div className="wallet-popover-actions">
          {address && <button type="button" className="button button-outline small" disabled={!current} onClick={refresh}><RefreshCw size={13} /> Refresh</button>}
          <button type="button" className="button button-outline small" onClick={() => { void disconnect(); setOpen(false) }}>Disconnect</button>
        </div>
      </>}
      {walletError && <p role="alert" className="alert-box">{walletError}</p>}
    </section>}
  </div>
}
