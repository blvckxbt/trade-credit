import { createTradeCredit, minimumDemoMargin, sameScope } from '../../sdk/index.ts'
import { usdc } from '../../sdk/money.ts'
import type { Command, DemoScope, Fill, MarketSnapshot, Outcome, ReserveSnapshot, Step, TxEngine } from '../../sdk/types.ts'
import { applyEvent, fixture, startingLedger } from './ledger.ts'
import type { LedgerEvent } from './ledger.ts'

export interface DemoOptions {
  outcome: Outcome
  fill: Fill
  interrupt: 'none' | 'reject-deposit' | 'fail-order' | 'timeout-borrow' | 'partial-close' | 'fail-repay' | 'fail-withdraw'
}
const DEFAULT: DemoOptions = { outcome: 'profit', fill: 'full', interrupt: 'none' }

type Checkpoint = { format: 1; events: LedgerEvent[]; pending: boolean }
type DemoConfig = {
  now?: () => number
  checkpoint?: string
  save?: (value: string) => void
  reserve?: Partial<Omit<ReserveSnapshot, 'scope'>>
  market?: Partial<Omit<MarketSnapshot, 'scope'>>
  executionPrice?: bigint
}
const scope = Object.freeze({ mode: 'demo', network: 'offline', wallet: 'Demo wallet', session: 'trade-credit-demo' }) satisfies DemoScope

function parseCheckpoint(raw: string): Checkpoint {
  const value = JSON.parse(raw, (_key, item: unknown) => {
    if (typeof item === 'string' && /^bigint:-?\d{1,32}$/.test(item)) return BigInt(item.slice(7))
    return item
  }) as Checkpoint
  if (value?.format !== 1 || !Array.isArray(value.events) || value.events.length > 100 ||
    typeof value.pending !== 'boolean' || (value.pending && value.events.at(-1)?.step !== 'borrow')) {
    throw new Error('Invalid demo checkpoint.')
  }
  return value
}

const interrupts: Partial<Record<Step, { setting: DemoOptions['interrupt']; result: 'failed' | 'rejected' }>> = {
  deposit: { setting: 'reject-deposit', result: 'rejected' },
  open: { setting: 'fail-order', result: 'failed' },
  repay: { setting: 'fail-repay', result: 'failed' },
  withdraw: { setting: 'fail-withdraw', result: 'failed' },
}

export function createDemo(config: DemoConfig = {}) {
  const now = config.now ?? Date.now
  let options = { ...DEFAULT }
  let checkpoint: Checkpoint = { format: 1, events: [], pending: false }
  let ledger = startingLedger(scope)
  let confirmed = ledger
  if (config.checkpoint) {
    try {
      checkpoint = parseCheckpoint(config.checkpoint)
      for (const event of checkpoint.events) {
        confirmed = ledger
        ledger = applyEvent(ledger, event)
        if (!ledger.journal.at(-1)?.note) throw new Error('Invalid demo event.')
      }
      if (!checkpoint.pending) confirmed = ledger
    } catch {
      checkpoint = { format: 1, events: [], pending: false }
      ledger = startingLedger(scope)
      confirmed = ledger
    }
  }

  const persist = () => config.save?.(JSON.stringify(checkpoint, (_key, item: unknown) =>
    typeof item === 'bigint' ? 'bigint:' + item.toString() : item))

  function record(event: LedgerEvent, pending = false) {
    ledger = applyEvent(ledger, event)
    checkpoint = { format: 1, events: [...checkpoint.events, event], pending }
    if (!pending) confirmed = ledger
    persist()
  }

  const engine: TxEngine = {
    status() {
      return { ledger: structuredClone(confirmed), needsReconcile: checkpoint.pending }
    },
    submit(requestScope, revision, command: Command) {
      if (!sameScope(requestScope, scope) || revision !== ledger.revision || checkpoint.pending) {
        throw new Error('Demo ledger requires an exact session and confirmed revision.')
      }
      const interrupt = interrupts[command.step]
      if (interrupt?.setting === options.interrupt) {
        options.interrupt = 'none'
        return interrupt.result
      }
      const { quote, step } = command
      if (quote && now() >= quote.expiresAt) throw new Error('Quote expired between actions. Review the confirmed state.')
      switch (step) {
        case 'pledge':
          if (!quote) throw new Error('Collateral pledge requires a reviewed quote.')
          record({ step, trade: quote.input })
          break
        case 'borrow': {
          if (!quote) throw new Error('Borrow requires a reviewed quote.')
          const pending = options.interrupt === 'timeout-borrow'
          if (pending) options.interrupt = 'none'
          record({ step, amount: quote.input.amount, interest: quote.interest }, pending)
          if (pending) return 'unknown'
          break
        }
        case 'open':
          if (!quote) throw new Error('Opening requires a reviewed price bound.')
          record({ step, fill: options.fill, outcome: options.outcome,
            price: config.executionPrice ?? quote.price, bound: quote.priceBound })
          break
        case 'close': {
          const partial = options.interrupt === 'partial-close'
          if (partial) options.interrupt = 'none'
          record({ step, partial })
          break
        }
        default:
          record({ step })
      }
      return 'confirmed'
    },
    reconcile(requestScope) {
      if (!sameScope(requestScope, scope)) throw new Error('The active demo account changed.')
      checkpoint = { ...checkpoint, pending: false }
      confirmed = ledger
      persist()
    },
  }

  const lending = {
    getReserve(): ReserveSnapshot {
      return {
        scope, asOf: now(), walletCollateral: confirmed.walletCollateral, pledgedCollateral: confirmed.pledgedCollateral,
        collateralPrice: fixture.stockPrice, liquidity: 8_000n * usdc, headroom: 3_500n * usdc, oracleFresh: true,
        liquidationBps: fixture.liquidationBps, borrowAprBps: 800n, originationFeeBps: 0n, unrelatedDebt: false,
        ...config.reserve,
      }
    },
  }
  const perps = {
    getMarket(): MarketSnapshot {
      return {
        scope, asOf: now(), price: fixture.solPrice, minimumMargin: minimumDemoMargin,
        tradeFeeBps: 0n, funding: 0n, unrelatedMargin: false, ...config.market,
      }
    },
  }

  const sdk = createTradeCredit({ scope, lending, perps, engine, now })
  return {
    sdk, lending, perps,
    configure(next: DemoOptions) { options = { ...next } },
    liquidateCollateral() {
      if (checkpoint.pending) throw new Error('Reconcile the demo loan before simulating collateral liquidation.')
      record({ step: 'liquidateCollateral' })
    },
    liquidate() {
      if (checkpoint.pending || !ledger.position || ledger.margin + ledger.position.unrealized > ledger.position.maintenance) {
        throw new Error('Perp margin has not reached the simulated liquidation threshold.')
      }
      record({ step: 'liquidate' })
    },
  }
}
