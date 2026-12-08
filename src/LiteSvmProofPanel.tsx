import { useState } from 'react'
import { ArrowUpRight, Check, CheckCircle2, Copy, Cpu, Download, ShieldCheck, Terminal } from 'lucide-react'

const setupCommands = [
  'npm ci',
  'npm --prefix scripts/solana ci',
  '(cd scripts/solana && npm run binaries -- ../../artifacts/evidence/solana/programs-recheck.json)',
  'npm run dev:lab',
].join('\n')

export function LiteSvmProofPanel() {
  const [copied, setCopied] = useState(false)

  async function copySetup() {
    try {
      await navigator.clipboard.writeText(setupCommands)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  return <>
    <div className="stats" aria-label="LiteSVM execution summary">
      <article className="panel">
        <div><Cpu size={17} /> Atomic opening</div>
        <strong>359,300 CU</strong>
        <small>762 bytes · Kamino + Phoenix</small>
      </article>
      <article className="panel">
        <div><CheckCircle2 size={17} /> Profit scenario</div>
        <strong>+$0.143895</strong>
        <small>Repaid from proceeds · SPYx released</small>
      </article>
      <article className="panel">
        <div><ShieldCheck size={17} /> Residual debt</div>
        <strong>$0.011052</strong>
        <small>Cleared via top-up · SPYx released</small>
      </article>
      <article className="panel">
        <div><Terminal size={17} /> Rollback proof</div>
        <strong>25 accounts</strong>
        <small>Writable state preserved on failure</small>
      </article>
    </div>

    <div className="dashboard-grid proof-grid">
      <section className="panel product-panel proof-panel" aria-label="Recorded LiteSVM results">
        <div className="panel-heading">
          <div><p className="eyebrow">Verified local VM proofs</p><h2>Profit &amp; Residual debt</h2></div>
          <span className="protocol-tag">LiteSVM 1.6.3</span>
        </div>
        <dl className="rows">
          <div><dt>Atomic opening</dt><dd>1 SPYx eq. pledged · 10 USDC debt · 0.01 SOL long</dd></div>
          <div><dt>Profit scenario (Controlled Test Market)</dt><dd>10.143895 USDC withdrawn · 0 synthetic top-up · +0.143895 USDC kept</dd></div>
          <div><dt>Residual debt scenario</dt><dd>9.988949 USDC proceeds · 0.011052 USDC explicit top-up · 0.99999999 SPYx released</dd></div>
          <div><dt>Rollback proof</dt><dd>25 writable accounts preserved · 5,000 local lamports fee</dd></div>
        </dl>
        <p className="panel-note">
          Executed deployed Kamino Lend 14.0.1 and Phoenix Rise 0.13.0 bytecode in isolated local LiteSVM runs.
          The profit scenario uses a controlled local fixture maker bid ($165.00 SOL) and is not live market profit.
        </p>
        <div className="hero-actions">
          <a className="button button-primary" href="./evidence.html">Technical Evidence <ArrowUpRight size={15} /></a>
          <a className="button button-outline small" href="./evidence/profit-litesvm.json" download><Download size={14} /> Profit JSON</a>
          <a className="button button-outline small" href="./evidence/loss-regression-litesvm.json" download><Download size={14} /> Loss JSON</a>
        </div>
      </section>

      <section className="panel product-panel proof-panel" aria-label="Local LiteSVM replay instructions">
        <div className="panel-heading">
          <div><p className="eyebrow">Run locally</p><h2>Local Sandbox setup</h2></div>
          <span className="protocol-tag">Node.js 22.12+ / 24</span>
        </div>
        <p className="panel-note">
          Interactive LiteSVM execution stays strictly local and is not exposed in production. Run the lab locally to
          unlock the full Sandbox Trading tab and generate fresh JSON traces:
        </p>
        <div className="proof-code-box">
          <div className="proof-code-bar">
            <span>Local setup commands</span>
            <button type="button" className="button button-outline small" onClick={copySetup}>
              {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy all</>}
            </button>
          </div>
          <pre className="evidence-code proof-code"><code>{setupCommands}</code></pre>
        </div>
        <p className="panel-note">
          Then open <code>http://127.0.0.1:5173/#app</code> and switch to <strong>Sandbox Trading (Local LiteSVM)</strong> to
          run Kamino and Phoenix stages step by step.
        </p>
      </section>
    </div>
  </>
}
