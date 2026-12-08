import { createRoot } from 'react-dom/client'
import { Brand } from './brand.tsx'
import './styles.css'

const trace = './evidence/litesvm-run.json'
const setup = [
  'npm ci',
  'npm --prefix scripts/solana ci',
  '(cd scripts/solana && npm run binaries -- ../../artifacts/evidence/solana/programs-recheck.json)',
  'npm run dev:lab',
].join('\n')

function TechnicalEvidence() {
  return <>
    <header className="site-header"><div className="shell header-inner">
      <Brand href="./index.html" />
      <div className="header-actions"><a className="button button-outline small" href="./index.html#app">Demo Mode</a></div>
    </div></header>
    <main className="shell dashboard wallet-page evidence-page">
      <div className="dashboard-heading">
        <div><p className="eyebrow">Local Protocol Execution · LiteSVM</p><h1>Technical Evidence</h1>
          <p>Kamino and Phoenix executed deployed program code with synthetic balances. Solana mainnet supplied public account data.</p></div>
      </div>
      <section className="panel product-panel">
        <h2>Recorded workflow</h2>
        <dl className="rows">
          <div><dt>Atomic opening</dt><dd>762 bytes · 359,412 CU</dd></div>
          <div><dt>Opening state</dt><dd>1 raw-unit-equivalent SPYx pledged · 10 USDC debt · 1 SOL base lot</dd></div>
          <div><dt>Rollback</dt><dd>25 accounts preserved · 5,000 local lamports charged to the payer</dd></div>
          <div><dt>Sequential settlement</dt><dd>9.988949 USDC repaid · 0.011052 USDC still due</dd></div>
          <div><dt>After fixture wallet repayment</dt><dd>Zero debt · 0.99999999 SPYx released in raw-unit-equivalent display</dd></div>
        </dl>
        <p className="panel-note">A fixed partial repay passed a separate atomic close simulation after cooldown. The recorded closure and repayment ran sequentially.</p>
        <div className="hero-actions"><a className="button button-primary" href={trace} download>Download Kamino and Phoenix JSON</a></div>
        <p className="panel-note">Run e8d8d268-bba2-4dff-8266-5703d19ec9ef · Program logs, simulation results and before/after account state.</p>
      </section>
      <section className="panel product-panel">
        <h2>Reproduce locally</h2>
        <p className="panel-note">Use the Trade Credit source checkout and Node.js 22.12+ or 24. The lab installs separately from the browser app.</p>
        <pre className="evidence-code"><code>{setup}</code></pre>
        <p className="panel-note">Open <code>http://127.0.0.1:5173/#app</code> and switch to <strong>Sandbox Trading (Local LiteSVM)</strong> to run each Kamino and Phoenix stage step by step and download the fresh JSON trace.</p>
        <p className="panel-note">Kamino Lend 14.0.1 · Phoenix Rise 0.13.0 · LiteSVM 1.6.3</p>
      </section>
      <dl className="mode-notes" aria-label="Execution modes">
        <div><dt><a href="./index.html#app">Demo Mode</a></dt><dd>Browser trading workflow with synthetic balances.</dd></div>
        <div><dt><a href="./index.html#wallet">Live Wallet</a></dt><dd>Phantom and Solflare for read-only xStocks balances inside the Dashboard.</dd></div>
        <div><dt>Local Protocol Execution</dt><dd>Fixed test workflow with separate fixture signers and local program state.</dd></div>
      </dl>
    </main>
  </>
}

createRoot(document.getElementById('evidence')!).render(<TechnicalEvidence />)
