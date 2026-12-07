import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { usd } from '../presentation.ts'
import { stepLabels, usdc } from '../sdk/index.ts'
import type { WorkflowPlan } from '../sdk/index.ts'
import type { createDemo } from '../integrations/demo/index.ts'

type Controller = ReturnType<typeof createDemo>['sdk']
const intent = { amount: 1_000n * usdc, side: 'long', leverage: 2 } as const

export function CreditWidget({ sdk }: { sdk: Controller }) {
  const [ledger, setLedger] = useState(() => sdk.getSessionStatus().ledger)
  const [review, setReview] = useState<WorkflowPlan>()
  const [error, setError] = useState('')
  const [working, setWorking] = useState(false)
  const open = !ledger.intent
  const settle = Boolean(ledger.position || ledger.margin || ledger.tradeCash)
  const release = !open && !settle && !ledger.debt && Boolean(ledger.pledgedCollateral)
  function prepare() {
    try {
      setError('')
      setReview(open ? sdk.prepareTrade(sdk.getCreditQuote(intent)) :
        settle ? sdk.prepareCloseAndRepay() : sdk.prepareRecovery('release'))
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'The SDK could not prepare this action.')
    }
  }
  async function confirm() {
    if (!review || working) return
    setWorking(true)
    try {
      const completed = await sdk.execute(review, () => true)
      setLedger(completed.ledger)
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'The SDK could not complete this action.')
    } finally {
      setWorking(false)
      setReview(undefined)
    }
  }
  return <section className="panel product-panel" aria-label="Trade Credit widget">
    <div className="panel-heading"><div><p className="eyebrow">Demo · SDK consumer</p><h2>Trade with Stocks</h2></div>
      <span className="mode"><span /> DEMO</span></div>
    <p className="panel-note">SPYx collateral · $1,000 USDC · SOL long at 2×</p>
    <dl className="rows">
      <div><dt>Debt</dt><dd data-testid="widget-debt">{usd(ledger.debt)}</dd></div>
      <div><dt>Position notional</dt><dd>{usd(ledger.position?.notional ?? 0n)}</dd></div>
      <div><dt>USDC returned</dt><dd data-testid="widget-payout">{usd(ledger.payout)}</dd></div>
    </dl>
    {(open || settle || release) && !review &&
      <button className="button button-primary" onClick={prepare}>{open ? 'Trade with Stocks' : settle ? 'Close & repay' : 'Release SPYx'} <ArrowRight size={16} /></button>}
    {review && <section aria-label="Review actions">
      <ol className="planned-steps">{review.commands.map(action => <li key={action.step}>{stepLabels[action.step]}</li>)}</ol>
      <p className="panel-note">{review.risk}</p>
      <div className="session-actions">
        <button className="button button-outline" disabled={working} onClick={() => setReview(undefined)}>Cancel</button>
        <button className="button button-primary" disabled={working} onClick={() => void confirm()}>Confirm demo action</button>
      </div>
    </section>}
    {ledger.released && <p className="panel-note" role="status">Collateral released.</p>}
    {error && <p className="risk-text panel-note" role="alert">{error}</p>}
  </section>
}
