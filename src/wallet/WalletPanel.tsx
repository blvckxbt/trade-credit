import { collateralAvailability, summarizeCollateral } from './collateral.ts'
import { useWalletPortfolio, walletProviders } from './useWalletPortfolio.ts'

export function WalletPanel({ standalone = false }: { standalone?: boolean }) {
  const {
    discovered, wallet, accounts, address, busy, walletError, current, portfolio, failed,
    connect, disconnect, selectAccount, refresh,
  } = useWalletPortfolio()
  const summary = portfolio ? summarizeCollateral(portfolio.holdings) : null

  return <div className={standalone ? 'wallet-stack' : 'wallet-terminal'} data-testid="live-wallet-panel">
    <section className="panel product-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Live Wallet · Solana mainnet · Read only</p>
          <h2>{wallet ? wallet.name + ' connected' : 'Connect Solana wallet'}</h2>
        </div>
        <span className="chip"><span className="status-dot" /> {wallet ? 'Mainnet read only' : 'No signature'}</span>
      </div>
      <p className="panel-note">
        {standalone
          ? 'The app sends your public address to its balance endpoint. Connecting requires no signature.'
          : 'Connect Phantom or Solflare to inspect real xStocks held at your address and their collateral status. Connecting requires no signature; trading below stays in Demo Mode.'}
      </p>
      {!wallet && <>
        <div className="hero-actions">{walletProviders.map(name => {
          const candidate = discovered.find(item => item.name === name)
          return candidate ? <button className="button button-primary" key={name} disabled={Boolean(busy)}
            onClick={() => void connect(candidate)}>{busy === name ? 'Connecting...' : 'Connect ' + name}</button>
            : <span className="chip" key={name}>{name} not detected</span>
        })}</div>
        {discovered.length === 0 && <p className="panel-note">Open this page in a browser with the Phantom or Solflare extension enabled.</p>}
      </>}
      {wallet && <>
        {accounts.length > 1 && <label className="wallet-account">Authorized account
          <select value={address} onChange={event => selectAccount(event.target.value)}>
            {accounts.map(account => <option key={account.address} value={account.address}>{account.label ?? account.address}</option>)}
          </select>
        </label>}
        {address ? <p className="wallet-address">{address}</p> :
          <p role="status">No authorized mainnet account is available. Switch to a Solana account or reconnect.</p>}
        <div className="hero-actions">
          {address && <button className="button button-outline" disabled={!current} onClick={refresh}>Refresh balances</button>}
          <button className="button button-outline" onClick={() => void disconnect()}>Disconnect</button>
        </div>
      </>}
      {walletError && <p role="alert" className="alert-box">{walletError}</p>}
    </section>

    {address && <section className="panel product-panel wallet-holdings" aria-label="xStocks holdings">
      <div className="panel-heading">
        <div><p className="eyebrow">Real mainnet holdings</p><h2>xStocks & collateral availability</h2></div>
        {summary && <span className="chip">{summary.total} xStock{summary.total === 1 ? '' : 's'} found</span>}
      </div>
      {failed && <p role="alert" className="alert-box">Could not verify balances on Solana mainnet. Retry with Refresh balances.</p>}
      {!current && <p role="status">Reading finalized token accounts...</p>}
      {portfolio && <>
        {portfolio.holdings.length ? <ul className="wallet-holdings-list">{portfolio.holdings.map(token => {
          const status = collateralAvailability(token)
          return <li className="wallet-holding-row" key={token.mint}>
            <div className="wallet-holding-head">
              <strong title={token.mint}>{token.symbol}</strong>
              <span className="wallet-holding-qty" title={token.raw + ' base units across ' + token.accounts + ' token account(s)'}>{token.amount}</span>
              <span className={'eligibility-badge ' + status.tone}>{status.badge}</span>
            </div>
            <p className="wallet-holding-detail">{status.detail}</p>
          </li>
        })}</ul> : <p className="panel-note">No xStocks from the issuer registry were found at this address.</p>}
        <p className="panel-note">Finalized slot {portfolio.slot.toLocaleString('en-US')} · {portfolio.registrySize} issuer mints checked · Registry dated {portfolio.registryDate}</p>
        <p className="panel-note">Read-only wallet view. Live Kamino obligations, mainnet deposits and real-funds quotes are not enabled.</p>
      </>}
    </section>}
  </div>
}
