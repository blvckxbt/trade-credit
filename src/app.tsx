import { useEffect, useState } from 'react'
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Boxes, CircleDollarSign,
  Layers3, MoveUpRight, ShieldCheck, Terminal,
} from 'lucide-react'
import { Dashboard } from './dashboard.tsx'
import type { WorkspaceMode } from './dashboard.tsx'
import { Brand } from './brand.tsx'
import { HeaderWallet } from './wallet/HeaderWallet.tsx'
import { useWalletPortfolio } from './wallet/useWalletPortfolio.ts'

const phases = [
  { Icon: Layers3, title: 'Pledge SPYx', subtitle: 'Tokenized equity collateral', value: '$5,000' },
  { Icon: CircleDollarSign, title: 'Borrow USDC', subtitle: 'Modeled on Kamino lending', value: '$1,000' },
  { Icon: MoveUpRight, title: 'Trade SOL-PERP', subtitle: 'Modeled on Phoenix perpetuals', value: '$2,000' },
  { Icon: ShieldCheck, title: 'Close & repay', subtitle: 'Apply confirmed trade proceeds', value: '$1,005' },
]

export function App() {
  const [route, setRoute] = useState(window.location.hash)
  const [workspace, setWorkspace] = useState<WorkspaceMode>(window.location.hash === '#wallet' ? 'wallet' : 'demo')
  const walletState = useWalletPortfolio()
  const isApp = route === '#app' || route === '#wallet'
  const isLabMode = import.meta.env.DEV && import.meta.env.MODE === 'lab'
  const headerBadge = !isApp || workspace === 'demo'
    ? 'DEMO'
    : workspace === 'sandbox'
      ? (isLabMode ? 'SANDBOX · LITESVM' : 'PROOF · LITESVM')
      : 'LIVE · READ ONLY'
  useEffect(() => {
    const navigate = () => {
      const next = window.location.hash
      setRoute(next)
      if (next === '#wallet') setWorkspace('wallet')
      else if (next === '#app') setWorkspace(current => current === 'wallet' ? 'demo' : current)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  useEffect(() => {
    if (route === '#how' || route === '#builders') requestAnimationFrame(() => document.getElementById(route.slice(1))?.scrollIntoView())
    else window.scrollTo(0, 0)
  }, [route])

  return <>
    <a className="skip" href={isApp ? '#dashboard-content' : '#landing-content'} onClick={event => {
      event.preventDefault()
      document.getElementById(isApp ? 'dashboard-content' : 'landing-content')?.focus()
    }}>Skip to content</a>
    <header className="site-header">
      <div className="shell header-inner">
        <Brand />
        <nav aria-label="Main navigation">
          <a href="#how">How it works</a>
          <a href="#builders">For builders</a>
          <a href="./evidence.html">Technical Evidence</a>
        </nav>
        <div className="header-actions">
          <span className="mode"><span /> {headerBadge}</span>
          {isApp ? <HeaderWallet state={walletState} /> : <a className="button button-outline small" href="#app">Open demo</a>}
        </div>
      </div>
    </header>
    <div hidden={!isApp}><Dashboard workspace={workspace} onWorkspaceChange={setWorkspace} walletState={walletState} /></div>
    {!isApp && <main id="landing-content" tabIndex={-1} className="shell">
      <section className="hero">
        <div className="hero-copy">
          <div className="hero-tag"><span /> A Solana hackathon prototype</div>
          <h1>Your stocks.<br /><em>Your trading<br className="hero-break" /> power.</em></h1>
          <p>Use tokenized stocks as collateral to access perpetual markets without selling them upfront.</p>
          <div className="hero-actions">
            <a href="#app" className="button button-primary">Launch demo</a>
          </div>
          <p className="hero-note">Demo Mode, read-only Live Wallet tab, and local LiteSVM proof in one workspace.</p>
        </div>
        <div className="flow-preview" aria-label="Illustrative trade lifecycle">
          <div className="panel flow-panel">
            <div className="flow-header">
              <div><p className="eyebrow">Transaction preview</p><h2>Stocks to margin</h2></div>
              <span className="chip"><span className="status-dot" /> Example</span>
            </div>
            <ol>
              {phases.map(({ Icon, title, subtitle, value }) =>
                <li key={title}>
                  <span className="flow-icon"><Icon size={19} /></span>
                  <span className="flow-description"><strong>{title}</strong><small>{subtitle}</small></span>
                  <span className="flow-value">{value}</span>
                </li>)}
            </ol>
            <div className="flow-footer"><ShieldCheck size={16} /> Collateral can be released once the debt is cleared.</div>
          </div>
        </div>
      </section>
      <section className="protocol-strip" aria-label="Intended asset and protocol path">
        <span className="protocol-caption">Solana integration</span>
        <span><span className="protocol-symbol stock-symbol">S</span> xStocks</span>
        <ArrowRight size={16} className="muted protocol-arrow" />
        <span><span className="protocol-symbol loan-symbol"><Layers3 size={15} /></span> Kamino</span>
        <ArrowRight size={16} className="muted protocol-arrow" />
        <span><span className="protocol-symbol perp-symbol"><MoveUpRight size={15} /></span> Phoenix</span>
      </section>
      <section id="how" className="explain-section">
        <div className="section-lead"><p className="eyebrow">How it works</p><h2>One flow for the trade and the loan.</h2>
          <p>Track what is pledged, what actually filled, and how much USDC is available to repay.</p></div>
        <div className="explain-grid">
          <article className="panel"><Layers3 /><h3>Pledge your equity</h3><p>SPYx backs a USDC loan in the tested Kamino flow. The demo limits the initial loan to 20% of the collateral value.</p></article>
          <article className="panel"><ArrowUpRight /><h3>Trade with borrowed margin</h3><p>Pick a direction and up to 2× leverage. The demo tracks filled exposure and unused margin independently.</p></article>
          <article className="panel"><ArrowDownRight /><h3>Close and settle</h3><p>Apply confirmed USDC to the debt. You can release SPYx once the debt is cleared. Trading losses can leave a balance due.</p></article>
        </div>
        <dl className="mode-notes" aria-label="Execution modes">
          <div><dt>Demo Mode</dt><dd>Simulated trading and balances.</dd></div>
          <div><dt>Local Protocol Execution</dt><dd>Local blockchain test. Kamino and Phoenix executed in LiteSVM with test balances.
            {import.meta.env.DEV && import.meta.env.MODE === 'lab' && <> <a href="#app" onClick={() => setWorkspace('sandbox')}>Open Sandbox Trading</a></>}</dd></div>
          <div><dt>Live Wallet</dt><dd>Read-only market snapshot and Solana mainnet wallet balances.</dd></div>
        </dl>
        <p className="source-row">Protocol references <a href="https://github.com/Kamino-Finance/klend-sdk">Kamino SDK <ArrowUpRight size={13} /></a>
          <a href="https://docs.phoenix.trade/">Phoenix docs <ArrowUpRight size={13} /></a></p>
        <a className="button button-outline small" href="./evidence.html">Technical Evidence <ArrowUpRight size={15} /></a>
      </section>
      <section id="builders" className="builders panel">
        <div><p className="eyebrow"><Boxes size={16} /> For builders</p>
          <h2>Bring “Trade with Stocks” to your interface.</h2>
          <p>The TypeScript SDK exposes quotes, reviewed workflows, and session reconciliation. The dashboard and CLI example run the same logic with the offline adapter.</p>
          <a className="button button-outline small" href="./widget.html">Try the widget</a>
        </div>
        <div className="code-sample"><span><Terminal size={15} /> TypeScript SDK</span><pre>{'const quote = sdk.getCreditQuote(input)\nconst plan = sdk.prepareTrade(quote)\nawait sdk.execute(plan, confirm)'} </pre><code>npm run example</code></div>
      </section>
    </main>}
    <footer className="site-footer shell"><Brand /><p>Solana hackathon prototype · Offline simulation · No protocol affiliation</p></footer>
  </>
}
