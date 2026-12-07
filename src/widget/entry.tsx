import { createRoot } from 'react-dom/client'
import { createDemo } from '../integrations/demo/index.ts'
import { CreditWidget } from './CreditWidget.tsx'
import market from '../../artifacts/evidence/solana/helius-markets.json'
import '../styles.css'

const { sdk } = createDemo()
createRoot(document.getElementById('widget-root')!).render(<main className="shell dashboard">
  <div className="dashboard-heading">
    <div><p className="eyebrow">Independent consumer</p><h1>Trade Credit SDK</h1>
      <p>Embeddable React example with its own local SDK session.</p></div>
    <a className="button button-outline" href="./index.html#app">Dashboard</a>
  </div>
  <div className="dashboard-grid">
    <CreditWidget sdk={sdk} />
    <aside className="panel product-panel" aria-label="Mainnet snapshot">
      <p className="eyebrow">Mainnet · Read-only snapshot</p>
      <h2>Verified market data</h2>
      <dl className="rows">
        <div><dt>Kamino · SPYx → USDC</dt><dd>{market.kamino.maxLtvPct}% max LTV</dd></div>
        <div><dt>Liquidation threshold</dt><dd>{market.kamino.liquidationLtvPct}% LTV</dd></div>
        <div><dt>Borrow APR at observation</dt><dd>{market.kamino.borrowAprPct.toFixed(2)}%</dd></div>
        <div><dt>Phoenix · On-chain market</dt><dd>{market.phoenix.onchainSymbol} perp</dd></div>
        <div><dt>Kamino reserve snapshot slot</dt><dd>{market.kamino.reserveSnapshotSlot}</dd></div>
        <div><dt>Phoenix asset map slot</dt><dd>{market.phoenix.assetMapSlot}</dd></div>
      </dl>
      <p className="panel-note">Captured from Solana RPC. The demo widget uses a separate synthetic ledger.</p>
    </aside>
  </div>
</main>)
