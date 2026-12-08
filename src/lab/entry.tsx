import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Brand } from '../brand.tsx'
import type { LabEvent, LabRun } from './types.ts'
import '../styles.css'

const stages = [
  ['kamino', 'cross-program atomic opening', 'Pledge SPYx, borrow USDC, fund margin and open SOL-PERP'],
  ['phoenix', 'closeReduceOnly', 'Close the Phoenix position reduce-only'],
  ['phoenix', 'withdraw', 'Withdraw confirmed proceeds after cooldown'],
  ['kamino', 'repayAvailableProceeds', 'Apply proceeds to the Kamino loan'],
  ['kamino', 'repay', 'Repay the residual debt with fixture USDC'],
  ['kamino', 'withdrawCollateral', 'Release available SPYx'],
  ['kamino', 'cross-program rollback', 'Verify rollback on Phoenix withdrawal failure'],
] as const

function saveTrace(run: LabRun) {
  const blob = new Blob([JSON.stringify(run, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'trade-credit-litesvm-' + run.id + '.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function StepEvidence({ event, title }: { event: LabEvent; title: string }) {
  return <details>
    <summary>{title}<small>{event.result} · {event.execution?.units} CU · {event.bytes} bytes</small></summary>
    <pre>{JSON.stringify({ before: event.before, after: event.after, execution: event.execution }, null, 2)}</pre>
  </details>
}

function LocalLab() {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [run, setRun] = useState<LabRun>()
  async function replay() {
    setRun(undefined)
    setFailure('')
    setBusy(true)
    try {
      const response = await fetch('/api/local-lab', { method: 'POST', credentials: 'omit', cache: 'no-store' })
      if (!response.headers.get('content-type')?.includes('application/json')) {
        throw new Error('Start the local server with npm run dev:lab.')
      }
      if (!response.ok) {
        const { error, id } = await response.json() as { error: string; id?: string }
        throw new Error(error + (id ? ' Run ' + id : ''))
      }
      setRun(await response.json() as LabRun)
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Local execution failed.')
    } finally { setBusy(false) }
  }

  return <>
    <header className="site-header"><div className="shell header-inner">
      <Brand href="./index.html" />
      <div className="header-actions"><a className="button button-outline small" href="./index.html#app">Demo Mode</a></div>
    </div></header>
    <main className="shell dashboard wallet-page">
      <div className="dashboard-heading">
        <div><p className="eyebrow">Local integration · LiteSVM</p><h1>Execute protocol workflow</h1>
          <p>Run deployed Kamino and Phoenix programs inside a fresh local VM.</p></div>
      </div>
      <section className="panel product-panel">
        <h2>SPYx → Kamino USDC → Phoenix SOL-PERP</h2>
        <p className="panel-note">The fixed scenario opens in one local transaction, closes, settles confirmed proceeds and releases the available pledge.</p>
        <p className="panel-note">The VM uses fixture signers and synthetic balances. Solana mainnet is read only.</p>
        <div className="hero-actions"><button className="button button-primary" disabled={busy} onClick={() => void replay()}>
          {busy ? 'Executing in LiteSVM…' : 'Run local trade and settlement'}
        </button></div>
        {busy && <p role="status">Creating the local VM and executing the fixture. The run can take up to 3 minutes.</p>}
        {failure && <p role="alert">{failure}</p>}
      </section>
      {run && <section className="panel product-panel lab-evidence" aria-label="Local execution evidence">
        <h2>Opening and settlement committed in LiteSVM</h2>
        <p className="panel-note">Run {run.id} · Local state and program logs</p>
        {stages.map(([venue, step, title]) => {
          const event = run[venue].events.find(item => item.step === step)
          return event && <StepEvidence key={step} event={event} title={title} />
        })}
        <button className="button button-outline" onClick={() => saveTrace(run)}>Download trace JSON</button>
      </section>}
    </main>
  </>
}

createRoot(document.getElementById('lab-root')!).render(<LocalLab />)
