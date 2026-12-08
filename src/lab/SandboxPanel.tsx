import { useEffect, useRef, useState } from 'react'
import {
  Activity, ArrowRight, Check, CircleDollarSign, ClipboardList, Copy, Download,
  Layers3, LockKeyhole, RotateCcw, Terminal, TriangleAlert, X, Zap,
} from 'lucide-react'
import { shortAddress } from '../wallet/HeaderWallet.tsx'
import type { SandboxScenario, SandboxStage, SandboxState, SandboxStepRecord } from './sandbox-types.ts'

const stageLabels: Record<SandboxStage, string> = {
  uninitialized: 'VM not started',
  ready: 'Ready to trade',
  open: 'Position open (LiteSVM)',
  residual_debt: 'Residual debt due',
  completed: 'Collateral released',
}

const lifecycle = [
  { id: 'sandbox-init', label: 'Initialize' },
  { id: 'cross-program atomic opening', label: 'Atomic Open' },
  { id: 'closeReduceOnly', label: 'Close & Cooldown' },
  { id: 'repay', label: 'Repay', alt: 'repayAvailableProceeds' },
  { id: 'withdrawCollateral', label: 'Release' },
] as const

function downloadJson(state: SandboxState) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'trade-credit-sandbox-' + (state.sessionId || 'trace') + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function CopyAddr({ value }: { value: string }) {
  const [ok, setOk] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(value); setOk(true); setTimeout(() => setOk(false), 1500) } catch {}
  }
  return <span className="addr-inline"><code title={value}>{shortAddress(value)}</code>
    <button type="button" className="addr-copy-btn" aria-label="Copy address" onClick={() => void copy()}>{ok ? <Check size={12} /> : <Copy size={12} />}</button>
  </span>
}

function ReviewOpenModal({ onCancel, onConfirm, busy, wallet }: { onCancel: () => void; onConfirm: () => void; busy: boolean; wallet: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className="review-dialog" aria-labelledby="sb-review-title" onCancel={onCancel}>
    <div className="panel-heading">
      <div><p className="eyebrow"><CircleDollarSign size={16} /> Local LiteSVM confirmation</p><h2 id="sb-review-title">Review &amp; Open Position</h2></div>
      <button type="button" className="icon-button" aria-label="Cancel review" onClick={onCancel}><X size={20} /></button>
    </div>
    <dl className="rows">
      <div><dt>Collateral pledged</dt><dd>1.00 SPYx (synthetic test token)</dd></div>
      <div><dt>Kamino USDC borrow</dt><dd>10.00 USDC</dd></div>
      <div><dt>Phoenix position</dt><dd>SOL-PERP Long · 0.01 SOL (1 base lot)</dd></div>
      <div><dt>Isolated test wallet</dt><dd><code>{shortAddress(wallet)}</code></dd></div>
      <div><dt>Execution mode</dt><dd>1 atomic v0 ALT tx + rollback proof</dd></div>
    </dl>
    <ol className="planned-steps">
      <li>Verify rollback on premature Phoenix withdraw (25 accounts preserved)</li>
      <li>Pledge 1 SPYx and borrow 10 USDC in Kamino Lend</li>
      <li>Deposit 10 USDC margin via Ember and open 0.01 SOL long on Phoenix</li>
    </ol>
    <p className="panel-note"><TriangleAlert size={16} /> Runs deployed Kamino and Phoenix bytecode inside local LiteSVM with synthetic funds only. No mainnet transactions or user keys.</p>
    <div className="review-actions">
      <button type="button" className="button button-outline" onClick={onCancel}>Cancel</button>
      <button type="button" className="button button-primary" disabled={busy} onClick={onConfirm}>Confirm Borrow &amp; Open <ArrowRight size={16} /></button>
    </div>
  </dialog>
}

function StepRow({ item, index }: { item: SandboxStepRecord; index: number }) {
  return <details className="sandbox-step">
    <summary>
      <span className="status-dot" /><strong>{index + 1}. {item.title}</strong>
      <small>{item.protocol} · {item.result}{item.units ? ' · ' + item.units + ' CU' : ''}{item.bytes ? ' · ' + item.bytes + ' B' : ''}</small>
    </summary>
    <div className="sandbox-step-body">
      {item.note && <p className="panel-note">{item.note}</p>}
      {(item.before !== undefined || item.after !== undefined) && <pre className="sandbox-pre">{JSON.stringify({ before: item.before, after: item.after }, null, 2)}</pre>}
      {item.logs && item.logs.length > 0 && <details className="sandbox-logs">
        <summary><Terminal size={14} /> Program logs ({item.logs.length} lines)</summary>
        <pre className="sandbox-pre">{item.logs.join('\n')}</pre>
      </details>}
    </div>
  </details>
}

function shortNum(display: string, decimals = 2) {
  const num = Number(display)
  return Number.isFinite(num) ? num.toFixed(decimals) : display
}

export default function SandboxPanel() {
  const [state, setState] = useState<SandboxState>({ sessionId: '', scenario: 'profit', stage: 'uninitialized', rpcHost: '', balances: null, steps: [] })
  const [selectedScenario, setSelectedScenario] = useState<SandboxScenario>('profit')
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [reviewOpen, setReviewOpen] = useState(false)

  useEffect(() => {
    void fetch('/api/local-sandbox', { cache: 'no-store' })
      .then(async res => {
        if (!res.ok) return
        const data = await res.json() as SandboxState
        setState(data)
        if (data.scenario) setSelectedScenario(data.scenario)
      }).catch(() => {})
  }, [])

  async function call(action: 'reset' | 'open' | 'close' | 'release', label: string, doneMessage = '', scenario?: SandboxScenario) {
    setBusy(label); setError(''); setNotice(''); setReviewOpen(false)
    try {
      const qs = action === 'reset' ? '?scenario=' + (scenario ?? selectedScenario) : ''
      const res = await fetch('/api/local-sandbox/' + action + qs, { method: 'POST', credentials: 'omit', cache: 'no-store' })
      if (!res.headers.get('content-type')?.includes('application/json')) throw new Error('Start the local lab server with npm run dev:lab.')
      const data = await res.json() as SandboxState & { error?: string }
      if (data.stage) { setState(data); setSelectedScenario(data.scenario) }
      if (!res.ok) throw new Error(data.error ?? 'Local LiteSVM execution failed.')
      if (doneMessage) setNotice(doneMessage)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Local LiteSVM execution failed.')
    } finally { setBusy('') }
  }

  const b = state.balances
  const hasDebt = Boolean(b && BigInt(b.kaminoDebtRaw) > 0n)
  const doneSteps = new Set(state.steps.map(s => s.step))
  const ltvNum = b?.kaminoLtvPct ? Number(b.kaminoLtvPct) : null
  const liqLtv = b?.kaminoLiquidationLtvPct ?? null

  return <div className="sandbox-root" data-testid="sandbox-panel">
    <ol className="lifecycle-strip" aria-label="Executed LiteSVM stages">{lifecycle.map((item, i) => {
      const done = doneSteps.has(item.id) || ('alt' in item && doneSteps.has(item.alt))
      return <li key={item.id} className={done ? 'done' : ''}><span>{done ? <Check size={12} /> : i + 1}</span>{item.label}</li>
    })}</ol>

    <div className="stats">
      <article className="panel"><div><Layers3 size={17} /> Test wallet SPYx</div>
        <strong>{b ? shortNum(b.spyxDisplay, 2) + ' SPYx' : 'Not initialized'}</strong>
        <small>{b ? b.spyxDisplay + ' wallet · ' + b.pledgedSpyxDisplay + ' pledged' : 'Initialize VM to fund fixture'}</small></article>
      <article className="panel"><div><LockKeyhole size={17} /> Kamino debt</div>
        <strong className={hasDebt ? 'risk-text' : ''} data-testid="sandbox-debt">{b ? '$' + b.kaminoDebtDisplay : 'Not initialized'}</strong>
        <small>{b ? 'Live Kamino obligation in VM' : 'No active obligation'}</small></article>
      <article className="panel"><div><Activity size={17} /> Phoenix position</div>
        <strong data-testid="sandbox-position">{b ? b.phoenixPositionDisplay : 'Not initialized'}</strong>
        <small>{b ? 'Margin: $' + b.phoenixMarginDisplay + ' USDC' : 'Boot VM to inspect trader'}</small></article>
      <article className="panel"><div><Zap size={17} /> Test wallet USDC</div>
        <strong>{b ? '$' + b.usdcDisplay : 'Not initialized'}</strong>
        <small>{b ? b.solDisplay + ' SOL test gas' : 'Isolated fixture wallet'}</small></article>
    </div>

    <div className="dashboard-grid">
      <section className="panel product-panel">
        <div className="panel-heading"><div><p className="eyebrow">Lending · Local LiteSVM</p><h2>Collateral</h2></div><span className="protocol-tag">Kamino Lend VM</span></div>
        <div className="asset-line">
          <span className="asset-icon stock-symbol">S</span>
          <div><strong>SPYx</strong><small>Synthetic fixture collateral</small></div>
          <strong className="asset-value">{b ? shortNum(b.spyxDisplay, 2) + ' / ' + shortNum(b.pledgedSpyxDisplay, 2) : '—'} <small>SPYx</small></strong>
        </div>
        <dl className="rows">
          <div><dt>VM stage</dt><dd data-testid="sandbox-stage">{stageLabels[state.stage]}</dd></div>
          <div><dt>Test wallet</dt><dd>{b ? <CopyAddr value={b.walletAddress} /> : 'Not initialized'}</dd></div>
          <div><dt>Kamino obligation</dt><dd>{b ? <CopyAddr value={b.obligationAddress} /> : 'Created on open'}</dd></div>
          <div><dt>Wallet / pledged SPYx</dt><dd>{b ? b.spyxDisplay + ' / ' + b.pledgedSpyxDisplay : 'Not initialized'}</dd></div>
          <div><dt>Kamino USDC debt</dt><dd className={hasDebt ? 'risk-text' : ''}>{b ? '$' + b.kaminoDebtDisplay : 'Not initialized'}</dd></div>
          <div><dt>LiteSVM slot</dt><dd>{b ? b.slot : 'VM not started'}</dd></div>
        </dl>
        {ltvNum !== null && liqLtv !== null ? <>
          <div className="ltv-heading"><span>Kamino VM LTV (oracle ${b?.kaminoOraclePriceUsd})</span><strong>{b?.kaminoLtvPct}% / {liqLtv}% liquidation LTV</strong></div>
          <div className="ltv-meter" role="meter" aria-label="Kamino VM loan to value" aria-valuemin={0} aria-valuemax={liqLtv} aria-valuenow={Math.min(liqLtv, ltvNum)}>
            <span style={{ width: Math.min(100, (ltvNum / liqLtv) * 100) + '%' }} />
          </div>
        </> : <p className="panel-note">LTV is computed from live Kamino VM debt and oracle state once collateral is pledged.</p>}
      </section>

      <section className="panel product-panel">
        <div className="panel-heading"><div><p className="eyebrow">Perpetuals · Local LiteSVM</p><h2>Trade ticket</h2></div><span className="protocol-tag">Phoenix Rise VM</span></div>
        <div className="asset-line">
          <span className="asset-icon sol-symbol"><span /><span /><span /></span>
          <div><strong>SOL-PERP · Long</strong><small>Fixed LiteSVM fixture</small></div>
          <strong className="asset-value">0.01 <small>SOL</small></strong>
        </div>
        <div className="segments" role="group" aria-label="LiteSVM market scenario">
          <button type="button" className={selectedScenario === 'profit' ? 'selected long' : ''} disabled={Boolean(busy)}
            onClick={() => { setSelectedScenario('profit'); if (state.stage !== 'uninitialized') void call('reset', 'Switching VM to Profit Scenario...', 'Switched to Profit Scenario (controlled local test market).', 'profit') }}>
            Profit (Test Market)
          </button>
          <button type="button" className={selectedScenario === 'loss' ? 'selected short' : ''} disabled={Boolean(busy)}
            onClick={() => { setSelectedScenario('loss'); if (state.stage !== 'uninitialized') void call('reset', 'Switching VM to Loss Regression...', 'Switched to Loss / Residual Debt regression scenario.', 'loss') }}>
            Loss / Residual (Regression)
          </button>
        </div>
        <dl className="rows">
          <div><dt>Scenario mode</dt><dd>{selectedScenario === 'profit' ? 'Controlled test market ($165 maker bid)' : 'Default Rise spread (residual debt)'}</dd></div>
          <div><dt>Collateral / Loan</dt><dd>1.00 SPYx / $10.00 USDC (fixed)</dd></div>
          <div><dt>Position size</dt><dd>0.01 SOL Long (1 base lot)</dd></div>
          <div><dt>Opening / Closing</dt><dd>1 atomic v0 ALT tx / Sequential + cooldown warp</dd></div>
          <div><dt>Phoenix trader</dt><dd>{b ? <CopyAddr value={b.phoenixTraderAddress} /> : 'Not initialized'}</dd></div>
          <div><dt>Phoenix cooldown</dt><dd>{b?.cooldownUntilSlot ? (b.cooldownActive ? 'Active until slot ' + b.cooldownUntilSlot + ' (local VM will warp slot)' : 'Cleared at slot ' + b.slot) : 'None active'}</dd></div>
          {b?.tradeProceedsDisplay && <div><dt>Phoenix proceeds / P&amp;L</dt><dd className={b.realizedPnlDisplay?.startsWith('+') ? 'positive' : 'risk-text'}>${b.tradeProceedsDisplay} ({b.realizedPnlDisplay} USDC)</dd></div>}
          {b?.netProfitUsdcDisplay && <div><dt>Net USDC profit kept</dt><dd className="positive" data-testid="sandbox-net-profit">${b.netProfitUsdcDisplay} USDC</dd></div>}
          {b && b.gasSpentSolDisplay !== '0.000000' && <div><dt>Net local SOL fees/rent</dt><dd>{b.gasSpentSolDisplay} SOL</dd></div>}
        </dl>
        {state.stage === 'completed' && state.scenario === 'profit' && b?.netProfitUsdcDisplay && <div className="feedback" role="status">
          <strong>Profit settled from real Phoenix proceeds (zero synthetic USDC top-up):</strong> Kamino loan repaid to $0.000000, {b.spyxDisplay} SPYx released, and <strong>${b.netProfitUsdcDisplay} USDC</strong> profit remains in the test wallet. Controlled local test market only.
        </div>}
        {state.stage === 'residual_debt' && b && <div className="alert-box">
          <strong>Residual Kamino debt: ${b.kaminoDebtDisplay} USDC.</strong> Trade proceeds could not cover full debt; SPYx stays pledged.
          Clearing requires <strong>+${b.residualTopUpDisplay ?? b.kaminoDebtDisplay} synthetic test USDC</strong> injected from local fixture wallet funding (not trade proceeds).
        </div>}
        <div className="session-actions">
          {state.stage === 'uninitialized' && <button className="button button-primary" disabled={Boolean(busy)} onClick={() => void call('reset', 'Booting LiteSVM Sandbox VM...')}>
            {busy || 'Initialize Sandbox VM'} <ArrowRight size={16} />
          </button>}
          {state.stage === 'ready' && <button className="button button-primary" disabled={Boolean(busy)} onClick={() => setReviewOpen(true)}>
            {busy || 'Review & Open'} <ArrowRight size={16} />
          </button>}
          {state.stage === 'open' && <button className="button button-primary" disabled={Boolean(busy)} onClick={() => void call('close', 'Running sequential Close, cooldown slot warp, withdraw & repay...')}>
            {busy || 'Close & Repay'} <ArrowRight size={16} />
          </button>}
          {state.stage === 'residual_debt' && <button className="button button-primary" disabled={Boolean(busy)} onClick={() => void call('release', 'Funding synthetic USDC top-up, repaying residual & releasing SPYx...')}>
            {busy || 'Repay Residual & Release SPYx'} <ArrowRight size={16} />
          </button>}
          {state.stage !== 'uninitialized' && <button className="button button-outline" disabled={Boolean(busy)} onClick={() => void call('reset', 'Resetting LiteSVM Sandbox VM...', 'Sandbox VM reset to a clean initial state.')}>
            <RotateCcw size={15} /> Reset Sandbox
          </button>}
          {state.steps.length > 0 && <button className="button button-outline" disabled={Boolean(busy)} onClick={() => downloadJson(state)}>
            <Download size={15} /> JSON
          </button>}
        </div>
        {busy && <p className="feedback" role="status">{busy}</p>}
        {notice && !busy && <p className="feedback" role="status">{notice}</p>}
        {error && <p className="alert-box" role="alert">{error}</p>}
      </section>
    </div>

    <details className="panel journal sandbox-journal">
      <summary><ClipboardList size={18} /> Technical execution trace &amp; program logs <span>{state.steps.length} executed step{state.steps.length === 1 ? '' : 's'}</span></summary>
      {state.steps.length ? <div className="sandbox-steps">{state.steps.map((item, i) => <StepRow key={item.step + '-' + i} item={item} index={i} />)}</div>
        : <p className="panel-note">Initialize the local LiteSVM VM to inspect before/after account states and Solana program logs.</p>}
    </details>
    <p className="disclosure">Local LiteSVM Sandbox executes deployed Kamino Lend and Phoenix Rise bytecode with synthetic fixture funds only. Opening is atomic (1 v0 ALT tx); closing is sequential with local VM slot warp for Phoenix cooldown. No real funds or mainnet transactions.</p>

    {reviewOpen && b && <ReviewOpenModal busy={Boolean(busy)} wallet={b.walletAddress} onCancel={() => setReviewOpen(false)}
      onConfirm={() => void call('open', 'Verifying rollback & executing atomic Borrow & Open in LiteSVM...')} />}
  </div>
}
