import { createRoot } from 'react-dom/client'
import { Brand } from '../brand.tsx'
import { WalletPanel } from './WalletPanel.tsx'
import '../styles.css'

function WalletPage() {
  return <>
    <header className="site-header"><div className="shell header-inner">
      <Brand href="./index.html" />
      <div className="header-actions"><a className="button button-outline small" href="./index.html#app">Demo Mode</a></div>
    </div></header>
    <main className="shell dashboard wallet-page">
      <div className="dashboard-heading">
        <div><p className="eyebrow">Live Wallet · Solana mainnet · Read only</p><h1>Wallet balances</h1>
          <p>Connect Phantom or Solflare to view xStocks held at your public address and their collateral status.</p></div>
      </div>
      <WalletPanel standalone />
    </main>
  </>
}

createRoot(document.getElementById('wallet-root')!).render(<WalletPage />)
