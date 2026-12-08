import { createRoot } from 'react-dom/client'
import { Brand } from './brand.tsx'
import './styles.css'

const profitTrace = './evidence/profit-litesvm.json'
const lossTrace = './evidence/loss-regression-litesvm.json'
const baselineTrace = './evidence/litesvm-run.json'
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
        <h2>Recorded workflows (Local LiteSVM)</h2>
        <dl className="rows">
          <div><dt>Atomic opening</dt><dd>762 bytes · 359,300 CU (~359,000 CU across verified runs)</dd></div>
          <div><dt>Opening state</dt><dd>1 raw-unit-equivalent SPYx pledged · 10 USDC debt · 0.01 SOL long (1 lot)</dd></div>
          <div><dt>Rollback proof</dt><dd>25 writable accounts preserved · 5,000 local lamports charged to payer</dd></div>
          <div><dt>Profit scenario (Controlled Test Market)</dt><dd>10.143895 USDC withdrawn · Kamino repaid from proceeds (0 synthetic top-up) · 0.99999999 SPYx released · +0.143895 USDC kept</dd></div>
          <div><dt>Loss / residual debt regression</dt><dd>9.988949 USDC proceeds · 0.011052 USDC residual debt cleared via explicit synthetic top-up · 0.99999999 SPYx released</dd></div>
        </dl>
        <p className="panel-note">Both scenarios execute deployed Kamino Lend 14.0.1 and Phoenix Rise 0.13.0 bytecode inside a single isolated LiteSVM VM per run. The profit scenario uses a controlled local fixture maker bid ($165.00 SOL) and is not live market profit.</p>
        <div className="hero-actions">
          <a className="button button-primary" href={profitTrace} download>Download Profit Scenario JSON</a>
          <a className="button button-outline" href={lossTrace} download>Download Loss Regression JSON</a>
          <a className="button button-outline" href={baselineTrace} download>Download Baseline Trace JSON</a>
        </div>
        <p className="panel-note">Profit session 650ad173-362f-433e-8d2a-13446d0611c5 · Loss session 1a966fb5-afc3-4b45-b829-5cc912f78817 · Baseline run e8d8d268-bba2-4dff-8266-5703d19ec9ef (359,412 CU).</p>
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
