import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  Activity, ArrowDownLeft, ArrowRight, ArrowUpRight, CircleDollarSign, CircleHelp, ClipboardList, FlaskConical,
  Layers3, LockKeyhole, RotateCcw, Shield, SlidersHorizontal, TriangleAlert, Wallet, X, Zap,
} from 'lucide-react'
import { createDemo } from './integrations/demo/index.ts'
import { canLiquidateCollateral, fixture } from './integrations/demo/ledger.ts'
import type { DemoOptions } from './integrations/demo/index.ts'
import { decimal, inputAmount, signedUsd, usd } from './presentation.ts'
import { minimumDemoMargin, parseUsdc, spyx, stepLabels } from './sdk/index.ts'
import type { CreditQuote, Ledger, Outcome, Side, Leverage, WorkflowPlan } from './sdk/index.ts'
import { WalletPanel } from './wallet/WalletPanel.tsx'
import type { WalletPortfolioState } from './wallet/WalletPanel.tsx'
import { LiteSvmProofPanel } from './LiteSvmProofPanel.tsx'

export type WorkspaceMode = 'demo' | 'sandbox' | 'wallet'

const key = 'trade-credit:demo-events:v1'
const initialOptions: DemoOptions = { outcome: 'profit', fill: 'full', interrupt: 'none' }
const sandboxAvailable = import.meta.env.DEV && import.meta.env.MODE === 'lab'
const SandboxPanel = sandboxAvailable ? lazy(() => import('./lab/SandboxPanel.tsx')) : null

function storage(action: 'load' | 'save' | 'reset', value?: string) {
  try {
    if (action === 'load') return sessionStorage.getItem(key) ?? undefined
    if (action === 'reset') sessionStorage.removeItem(key)
    if (action === 'save' && value) sessionStorage.setItem(key, value)
  } catch {
    // The in-memory demo also works when storage is disabled.
  }
}

function statusLabel(ledger: Ledger, needsReconcile: boolean) {
  if (needsReconcile) return 'Reconciliation required'
  if (ledger.journal.at(-1)?.step === 'liquidateCollateral') return 'Collateral liquidated'
  if (ledger.position && ledger.journal.at(-1)?.step === 'close') return 'Partial close'
  if (ledger.position) return ledger.fill === 'partial' ? 'Partial fill' : 'Position open'
  if (ledger.released) return 'Collateral released'
  if (ledger.repaid > 0n && ledger.debt > 0n && !ledger.tradeCash && !ledger.margin) return 'Residual debt'
  if (ledger.journal.at(-1)?.step === 'liquidate') return 'Position liquidated'
  if (ledger.fill === 'none' && ledger.margin > 0n) return 'No fill · margin available'
  if (ledger.debt > 0n && ledger.tradeCash > 0n) return 'Loan confirmed'
  if (ledger.margin > 0n) return 'Margin funded'
  if (ledger.repaid > 0n && ledger.debt === 0n) return 'Loan repaid'
  if (ledger.pledgedCollateral) return 'Collateral pledged'
  return 'Ready'
}

function Rows({ children }: { children: ReactNode }) { return <dl className="rows">{children}</dl> }
function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>
}

function ReviewDialog({ children, onCancel }: { children: ReactNode; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return <dialog ref={ref} className="review-dialog" aria-labelledby="review-title" onCancel={onCancel}>
    {children}
  </dialog>
}

export function Dashboard({
  workspace = 'demo',
  onWorkspaceChange,
  walletState,
}: {
  workspace?: WorkspaceMode
  onWorkspaceChange?: (next: WorkspaceMode) => void
  walletState?: WalletPortfolioState
} = {}) {
  const [demo, setDemo] = useState(() => createDemo({ checkpoint: storage('load'), save: value => storage('save', value) }))
  const [status, setStatus] = useState(demo.sdk.getSessionStatus)
  const [options, setOptions] = useState(initialOptions)
  const [amount, setAmount] = useState('1000')
  const [side, setSide] = useState<Side>('long')
  const [leverage, setLeverage] = useState<Leverage>(2)
  const [review, setReview] = useState<{ title: string; label: string; plan: WorkflowPlan; quote?: CreditQuote } | null>(null)
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  const ledger = status.ledger
  const reserve = demo.lending.getReserve()
  const collateralValue = (ledger.walletCollateral + ledger.pledgedCollateral) * (reserve.collateralPrice ?? 0n) / spyx
  const equity = ledger.margin + (ledger.position?.unrealized ?? 0n)
  const requestAmount = ledger.intent?.amount ?? parseUsdc(amount)
  const activeSide = ledger.intent?.side ?? side
  const activeLeverage = ledger.intent?.leverage ?? leverage
  const lastAction = ledger.journal.at(-1)?.step
  const closePreview = demo.sdk.estimateClose()

  const settled = lastAction === 'repay' || lastAction === 'manualRepay'
  const canOpen = !ledger.openingSettled && !ledger.released && !status.needsReconcile
  const canSettle = !settled && !ledger.released && Boolean(ledger.position || ledger.margin || ledger.tradeCash || ledger.debt)
  const canManualRepay = !ledger.position && !ledger.margin && !ledger.tradeCash && ledger.debt > 0n && ledger.ownedUsdc > 0n
  const canRelease = ledger.pledgedCollateral > 0n && !ledger.debt && !ledger.margin && !ledger.position
  const canLiquidate = ledger.position && equity <= ledger.position.maintenance
  const canStressCollateral = canLiquidateCollateral(ledger)
  let limit = 0n
  let ticketQuote: CreditQuote | undefined
  let quoteError = ''
  if (canOpen) {
    try {
      limit = demo.sdk.getCreditQuote({ side: activeSide, leverage: activeLeverage, amount: ledger.intent?.amount ?? minimumDemoMargin }).limit
      if (requestAmount === null) throw new Error('Enter a USDC amount with up to 6 decimal places.')
      ticketQuote = demo.sdk.getCreditQuote({ side: activeSide, leverage: activeLeverage, amount: requestAmount })
    } catch (error) {
      quoteError = error instanceof Error ? error.message : 'Quote unavailable.'
    }
  }

  function run(action: () => void) {
    setFeedback('')
    try {
      action()
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'The demo could not complete this action.')
    }
    setStatus(demo.sdk.getSessionStatus())
  }

  function setDemoOptions(next: DemoOptions) {
    demo.configure(next)
    setOptions(next)
  }

  function reset() {
    storage('reset')
    const next = createDemo({ save: value => storage('save', value) })
    setDemo(next)
    setStatus(next.sdk.getSessionStatus())
    setAmount('1000')
    setSide('long')
    setLeverage(2)
    setOptions(initialOptions)
    setFeedback('Demo session reset.')
    window.scrollTo(0, 0)
  }

  function openReview(event: FormEvent) {
    event.preventDefault()
    if (!ticketQuote) return
    run(() => {
      const quote = demo.sdk.getCreditQuote(ticketQuote.input)
      setReview({ title: 'Review your trade', label: 'Trade with stocks', plan: demo.sdk.prepareTrade(quote), quote })
    })
  }

  function settlementReview(step?: 'manualRepay' | 'release') {
    run(() => {
      if (step) setReview({ title: stepLabels[step], label: stepLabels[step], plan: demo.sdk.prepareRecovery(step) })
      else setReview({
        title: ledger.position ? 'Close & repay' : 'Unwind & repay',
        label: ledger.position ? 'Confirm close & repay' : 'Confirm unwind',
        plan: demo.sdk.prepareCloseAndRepay(),
      })
    })
  }

  async function confirm() {
    if (!review || busy) return
    setBusy(true)
    setFeedback('')
    try {
      const completed = await demo.sdk.execute(review.plan, () => true)
      setStatus(completed)
      const messages = {
        confirmed: '',
        failed: 'The simulated action failed. Confirmed steps remain in the journal. You can retry from the latest state.',
        rejected: 'Signature declined. Confirmed steps remain in the journal. Resume or unwind.',
        unknown: 'Borrow confirmation is unknown. Reconcile this session before retrying.',
        partial: 'The position closed in part. Close the remainder before withdrawing margin.',
      }
      setFeedback(messages[completed.result])
      requestAnimationFrame(() => {
        const session = document.getElementById('trade-session')
        session?.focus({ preventScroll: true })
        session?.scrollIntoView({ block: 'start' })
      })
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'The demo could not complete this action.')
      setStatus(demo.sdk.getSessionStatus())
    } finally {
      setBusy(false)
      setReview(null)
      setOptions({ ...options, interrupt: 'none' })
      demo.configure({ ...options, interrupt: 'none' })
    }
  }

  const collateralLtv = collateralValue > 0n ? ledger.debt * 10_000n / collateralValue : 0n
  const liquidationPrice = ledger.pledgedCollateral > 0n && ledger.debt > 0n
    ? ledger.debt * spyx * 10_000n / (ledger.pledgedCollateral * reserve.liquidationBps)
    : null

  return <main className="shell dashboard" id="dashboard-content" tabIndex={-1}>
    <div className="dashboard-heading">
      <div><p className="eyebrow"><Activity size={15} /> Trade workspace</p><h1>Overview</h1>
        <p>{workspace === 'sandbox'
          ? sandboxAvailable
            ? 'Execute real Kamino and Phoenix programs in an isolated local LiteSVM VM with test funds.'
            : 'Verified Kamino Lend and Phoenix Rise bytecode execution proofs from isolated local LiteSVM runs.'
          : workspace === 'wallet'
            ? 'Inspect real xStocks held at your Solana mainnet address and their collateral availability (read only).'
            : 'Simulated SPYx collateral lending and SOL perpetual trading. Switch to Live Wallet to inspect real mainnet xStocks.'}</p></div>
      <span className="chip"><span className="status-dot" /> {workspace === 'sandbox' ? (sandboxAvailable ? 'Local LiteSVM Sandbox' : 'LiteSVM Proof · Read Only') : workspace === 'wallet' ? 'Mainnet Read Only' : 'Simulated Demo Mode'}</span>
    </div>

    <div className="segments mode-switcher tabs-3" role="group" aria-label="Workspace execution mode">
      <button type="button" className={workspace === 'demo' ? 'selected long' : ''} aria-pressed={workspace === 'demo'}
        onClick={() => onWorkspaceChange?.('demo')}>Demo Mode (Simulated)</button>
      <button type="button" className={workspace === 'sandbox' ? 'selected long' : ''} aria-pressed={workspace === 'sandbox'}
        onClick={() => onWorkspaceChange?.('sandbox')}>{sandboxAvailable ? 'Sandbox Trading (Local LiteSVM)' : 'LiteSVM Proof'}</button>
      <button type="button" className={workspace === 'wallet' ? 'selected long' : ''} aria-pressed={workspace === 'wallet'}
        onClick={() => onWorkspaceChange?.('wallet')}>Live Wallet (Read Only)</button>
    </div>

    {workspace === 'demo' && !sandboxAvailable && (
      <div className="demo-divider" aria-label="Demo Mode boundary">
        <p className="eyebrow">Demo Mode · Synthetic balances</p>
        <p>Local LiteSVM Sandbox runs via <code>npm run dev:lab</code>. <a className="inline-link" href="./evidence.html">View Technical Evidence &amp; local replay guide</a></p>
      </div>
    )}

    {workspace === 'sandbox' ? (
      SandboxPanel
        ? <Suspense fallback={<p className="panel-note">Loading Local LiteSVM Sandbox...</p>}><SandboxPanel /></Suspense>
        : <LiteSvmProofPanel />
    ) : workspace === 'wallet' ? (
      <WalletPanel state={walletState} />
    ) : <>

    <div className="stats">
      <article className="panel"><div><Layers3 size={17} /> Collateral value</div><strong>{usd(collateralValue)}</strong><small>SPYx in this demo</small></article>
      <article className="panel"><div><LockKeyhole size={17} /> Outstanding debt</div><strong className={ledger.debt ? 'risk-text' : ''} data-testid="outstanding-debt">{usd(ledger.debt)}</strong><small>USDC including interest</small></article>
      <article className="panel"><div><Zap size={17} /> Available trading credit</div><strong>{usd(ledger.principal ? 0n : limit)}</strong><small>20% demo lending target</small></article>
      <article className="panel"><div><Activity size={17} /> Position equity</div><strong>{usd(equity)}</strong><small>Margin + unrealized P&L</small></article>
    </div>

    <div className="dashboard-grid">
      <section className="panel product-panel">
        <div className="panel-heading"><div><p className="eyebrow">Lending</p><h2>Collateral</h2></div><span className="protocol-tag">Kamino model</span></div>
        <div className="asset-line">
          <span className="asset-icon stock-symbol">S</span>
          <div><strong>SPYx</strong><small>SP500 xStock</small></div>
          <strong className="asset-value">{decimal(ledger.walletCollateral + ledger.pledgedCollateral, 8)} <small>SPYx</small></strong>
        </div>
        <Rows>
          <Row label="In demo wallet">{decimal(ledger.walletCollateral, 8)} SPYx</Row>
          <Row label="Pledged"><span data-testid="pledged-collateral">{decimal(ledger.pledgedCollateral, 8)} SPYx</span></Row>
          <Row label="Current loan-to-value">{decimal(collateralLtv, 2, 1)}%</Row>
          <Row label="Illustrative borrow APR">{reserve.borrowAprBps === null ? 'Unavailable' : decimal(reserve.borrowAprBps, 2, 1) + '%'}</Row>
        </Rows>
        <div className="ltv-heading"><span>Lending risk</span><strong>{decimal(collateralLtv, 2, 1)}% / 60% liquidation LTV</strong></div>
        <div className="ltv-meter" role="meter" aria-label="Collateral loan to value" aria-valuemin={0} aria-valuemax={60}
          aria-valuenow={Math.min(60, Number(collateralLtv) / 100)}><span style={{ width: Math.min(100, Number(collateralLtv) / 60) + '%' }} /></div>
        <p className="panel-note"><CircleHelp size={15} /> SPYx stays pledged while the balance is due.</p>
      </section>

      <section className="panel product-panel">
        <div className="panel-heading"><div><p className="eyebrow">Perpetuals</p><h2>Trade ticket</h2></div><span className="protocol-tag">Phoenix model</span></div>
        <div className="asset-line">
          <span className="asset-icon sol-symbol"><span /><span /><span /></span>
          <div><strong>SOL-PERP</strong><small>Solana perpetual</small></div>
          <strong className="asset-value">{usd(demo.perps.getMarket().price ?? 0n)} <small>demo price</small></strong>
        </div>
        <form onSubmit={openReview}>
          <div className="segments" role="group" aria-label="Position direction">
            <button type="button" className={activeSide === 'long' ? 'selected long' : ''} aria-pressed={activeSide === 'long'}
              disabled={Boolean(ledger.intent) || !canOpen} onClick={() => setSide('long')}><ArrowUpRight size={16} /> Long</button>
            <button type="button" className={activeSide === 'short' ? 'selected short' : ''} aria-pressed={activeSide === 'short'}
              disabled={Boolean(ledger.intent) || !canOpen} onClick={() => setSide('short')}><ArrowDownLeft size={16} /> Short</button>
          </div>
          <div className="field-pair">
            <label htmlFor="margin">Margin amount
              <span className="amount-field"><input id="margin" inputMode="decimal" value={ledger.intent ? inputAmount(ledger.intent.amount) : amount}
                disabled={Boolean(ledger.intent) || !canOpen} onChange={event => setAmount(event.target.value)} />
              <button type="button" disabled={!canOpen || Boolean(ledger.intent) || limit === 0n}
                onClick={() => setAmount(inputAmount(limit))}>Max</button><span>USDC</span></span>
            </label>
            <label htmlFor="leverage">Leverage
              <select id="leverage" value={activeLeverage} disabled={Boolean(ledger.intent) || !canOpen}
                onChange={event => setLeverage(event.target.value === '1' ? 1 : 2)}>
                <option value="1">1×</option><option value="2">2×</option>
              </select>
            </label>
          </div>
          <Rows>
            <Row label="Position notional">{ticketQuote ? usd(ticketQuote.notional) : '—'}</Row>
            <Row label={activeSide === 'long' ? 'Maximum entry price' : 'Minimum entry price'}>{ticketQuote ? usd(ticketQuote.priceBound) : '—'}</Row>
            <Row label="Illustrative interest">{ticketQuote ? usd(ticketQuote.interest) : '—'}</Row>
          </Rows>
          {quoteError && <p className="risk-text form-error" role="status">{quoteError}</p>}
          <button type="submit" className="button button-primary full" disabled={!ticketQuote || busy}>
            {ledger.intent && canOpen ? 'Review & resume' : 'Review & trade'} <ArrowRight size={17} />
          </button>
        </form>
      </section>
    </div>

    <div className="dashboard-grid secondary-grid">
      <section className="panel product-panel position-panel" id="trade-session" tabIndex={-1} aria-labelledby="trade-session-title">
        <div className="panel-heading"><div><p className="eyebrow">Position & repayment</p><h2 id="trade-session-title">Trade session</h2></div>
          <span className={'chip ' + (ledger.debt > 0n && settled ? 'negative-chip' : '')} data-testid="session-status"><span className="status-dot" />{statusLabel(ledger, status.needsReconcile)}</span></div>
        {ledger.intent ? <>
          {ledger.position && <div className="position-title"><span className={'position-side ' + ledger.position.side}>{ledger.position.side} {ledger.position.leverage}×</span>
            <strong>SOL-PERP</strong><span className={ledger.position.unrealized >= 0n ? 'positive' : 'risk-text'}>{signedUsd(ledger.position.unrealized)}</span></div>}
          <Rows>
            {ledger.position && <>
              <Row label="Filled notional">{usd(ledger.position.notional)}</Row>
              <Row label="Entry / mark price">{usd(ledger.position.entry)} / {usd(ledger.position.mark)}</Row>
              <Row label="Unrealized P&L">{signedUsd(ledger.position.unrealized)}</Row>
              <Row label="Funding (demo)">$0.00</Row>
            </>}
            <Row label="Realized P&L">{signedUsd(ledger.realized)}</Row>
            <Row label="Confirmed repayment"><span data-testid="repaid">{usd(ledger.repaid)}</span></Row>
            <Row label="Debt remaining"><span data-testid="debt-remaining" className={ledger.debt > 0n ? 'risk-text' : ''}>{usd(ledger.debt)}</span></Row>
            <Row label="USDC returned"><span data-testid="payout">{usd(ledger.payout)}</span></Row>
            {canSettle && <Row label="Estimated available for settlement">{usd(closePreview.available)}</Row>}
            {canManualRepay && <Row label="Demo wallet USDC">{usd(ledger.ownedUsdc)}</Row>}
          </Rows>
          {ledger.debt > 0n && settled && <p className="panel-note risk-text"><LockKeyhole size={15} /> SPYx remains pledged until the remaining debt is paid.</p>}
        </> : <div className="empty-position"><Activity size={22} /> <div><strong>No active position</strong><p>Review a trade to see the position and repayment plan.</p></div></div>}
        {feedback && <p className="feedback" role="status">{feedback}</p>}
        <div className="session-actions">
          {status.needsReconcile ? <button className="button button-primary" onClick={() => run(() => {
            demo.sdk.reconcileSession()
            setFeedback('Session reconciled from the demo ledger. Review & resume or unwind the confirmed loan.')
          })}>Reconcile session <RotateCcw size={16} /></button> : <>
            {canLiquidate && <button className="button button-outline" onClick={() => run(() => demo.liquidate())}>Simulate perp liquidation</button>}
            {canSettle && <button className="button button-primary" onClick={() => settlementReview()}>
              {ledger.position ? 'Close & repay' : 'Unwind & repay'} <ArrowRight size={16} /></button>}
            {canManualRepay && !canSettle && <button className="button button-primary" onClick={() => settlementReview('manualRepay')}>Repay with wallet USDC <Wallet size={16} /></button>}
            {canRelease && <button className="button button-outline" onClick={() => settlementReview('release')}>Release SPYx <ArrowUpRight size={16} /></button>}
          </>}
        </div>
      </section>

      <aside className="panel product-panel simulator">
        <div className="panel-heading"><div><p className="eyebrow">Demo controls</p><h2>Scenario lab</h2></div><FlaskConical size={21} className="faint" /></div>
        <div className="segments" role="group" aria-label="Settlement outcome">
          {(['profit', 'loss'] satisfies Outcome[]).map(outcome => <button key={outcome} type="button"
            disabled={ledger.openingSettled} aria-pressed={options.outcome === outcome}
            className={options.outcome === outcome ? 'selected ' + (outcome === 'profit' ? 'long' : 'short') : ''}
            onClick={() => setDemoOptions({ ...options, outcome })}>{outcome === 'profit' ? 'Profit' : 'Loss'}</button>)}
        </div>
        <details>
          <summary><SlidersHorizontal size={15} /> Fill & failure settings</summary>
          <div className="advanced-fields">
            <label>Order fill<select value={options.fill} disabled={ledger.openingSettled}
              onChange={event => setDemoOptions({ ...options, fill: event.target.value as DemoOptions['fill'] })}>
              <option value="full">Full fill</option><option value="partial">Partial fill</option><option value="none">No fill</option>
            </select></label>
            <label>Next interruption<select value={options.interrupt}
              onChange={event => setDemoOptions({ ...options, interrupt: event.target.value as DemoOptions['interrupt'] })}>
              <option value="none">None</option><option value="reject-deposit">Decline margin signature</option>
              <option value="fail-order">Order submission fails</option><option value="timeout-borrow">Borrow confirmation times out</option>
              <option value="partial-close">Partial close</option><option value="fail-withdraw">Withdrawal fails</option><option value="fail-repay">Repayment fails</option>
            </select></label>
            <label className="checkbox"><input type="checkbox" checked={options.outcome === 'liquidation'} disabled={ledger.openingSettled}
              onChange={event => setDemoOptions({ ...options, outcome: event.target.checked ? 'liquidation' : 'profit' })} /> Stress perp to liquidation</label>
            {canStressCollateral && <button className="button button-outline" disabled={status.needsReconcile}
              onClick={() => run(() => {
                demo.liquidateCollateral()
                setFeedback('Stock shock applied. Check the confirmed debt and remaining perp margin.')
              })}>Simulate SPYx drop to {usd(fixture.stressedStockPrice)}</button>}
          </div>
        </details>
        <button className="button button-outline full" onClick={reset}><RotateCcw size={15} /> Reset demo</button>
        <p className="panel-note">Demo balances and events are saved for this browser tab.</p>
      </aside>
    </div>

    <div className="risk-grid">
      <article className="panel risk-panel"><Shield size={20} /><div><h3>Collateral risk</h3>
        <p>Falling SPYx prices can trigger liquidation. {liquidationPrice !== null ? 'Demo liquidation estimate ' + usd(liquidationPrice) + ' per SPYx.' : 'The demo uses a 60% liquidation LTV.'}</p></div></article>
      <article className="panel risk-panel"><TriangleAlert size={20} /><div><h3>Perp margin risk</h3>
        <p>A liquidated position can leave the loan outstanding. {ledger.position ? 'Demo maintenance margin ' + usd(ledger.position.maintenance) + '.' : 'Actual funding, fees and slippage vary.'}</p></div></article>
    </div>
    <details className="panel journal">
      <summary><ClipboardList size={18} /> Transaction journal <span>{ledger.journal.length} confirmed demo steps</span></summary>
      {ledger.journal.length ? <ol>{ledger.journal.map(item => <li key={item.revision}>
        <span className="status-dot" /><div><strong>{stepLabels[item.step]}</strong><p>{item.note}</p></div>
      </li>)}</ol> : <p>Confirmed actions will appear here as you progress.</p>}
    </details>
    <p className="disclosure">Demo Mode runs an offline simulation with synthetic balances and no wallet signing or on-chain execution. Read-only mainnet balances are available separately in Live Wallet, and deployed Kamino and Phoenix bytecode runs separately in the local LiteSVM lab.</p>

    {review && <ReviewDialog onCancel={() => setReview(null)}>
      <div className="panel-heading"><div><p className="eyebrow"><CircleDollarSign size={16} /> Demo confirmation</p><h2 id="review-title">{review.title}</h2></div>
        <button className="icon-button" aria-label="Cancel review" onClick={() => setReview(null)}><X size={20} /></button></div>
      {review.quote ? <Rows>
        <Row label="Pledge value">{usd(review.quote.collateralValue)}</Row>
        <Row label="USDC principal">{usd(review.quote.input.amount)}</Row>
        <Row label="Position">{review.quote.input.side.toUpperCase()} {review.quote.input.leverage}× · {usd(review.quote.notional)}</Row>
        <Row label={review.quote.input.side === 'long' ? 'Maximum entry / expires' : 'Minimum entry / expires'}>{usd(review.quote.priceBound)} · 30s quote</Row>
        <Row label="Interest / fees / funding">{usd(review.quote.interest)} / {usd(review.quote.openingFee + review.quote.networkFee)} / {usd(review.quote.funding)}</Row>
      </Rows> : review.plan.commands.some(command => command.step === 'repay') && <Rows>
        <Row label="Estimated USDC for settlement">{usd(closePreview.available)}</Row>
        <Row label="Estimated repayment">{usd(closePreview.paid)}</Row>
        <Row label="Estimated debt remaining">{usd(closePreview.debtRemaining)}</Row>
        <Row label="Estimated USDC returned">{usd(closePreview.cashRemaining)}</Row>
      </Rows>}
      <ol className="planned-steps">{review.plan.commands.map(command => <li key={command.step}>{stepLabels[command.step]}</li>)}</ol>
      <p className="panel-note"><TriangleAlert size={17} /> {review.plan.risk}</p>
      <p className="panel-note">Sequential demo steps · 1 confirmation · Non-atomic</p>
      <div className="review-actions"><button className="button button-outline" onClick={() => setReview(null)}>Cancel</button>
        <button className="button button-primary" disabled={busy} onClick={() => void confirm()}>{review.label} <ArrowRight size={16} /></button></div>
    </ReviewDialog>}
    </>}
  </main>
}
