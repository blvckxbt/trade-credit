import { min, mulBps, repayment, spyx, usdc } from '../../sdk/money.ts'
import type { DemoScope, Fill, Ledger, Outcome, Position, Step, TradeInput } from '../../sdk/types.ts'

export const fixture = {
  collateral: 10n * spyx,
  stockPrice: 500n * usdc,
  solPrice: 100n * usdc,
  liquidationBps: 6_000n,
  stressedStockPrice: 50n * usdc,
  maintenanceBps: 500n,
  walletUsdc: 500n * usdc,
}

export type LedgerEvent =
  | { step: 'pledge'; trade: TradeInput }
  | { step: 'borrow'; amount: bigint; interest: bigint }
  | { step: 'open'; fill: Fill; outcome: Outcome; price: bigint; bound: bigint }
  | { step: 'close'; partial: boolean }
  | { step: Exclude<Step, 'pledge' | 'borrow' | 'open' | 'close'> | 'liquidate' | 'liquidateCollateral' }

export function startingLedger(scope: DemoScope): Ledger {
  return {
    scope, revision: 0, walletCollateral: fixture.collateral, pledgedCollateral: 0n,
    principal: 0n, debt: 0n, tradeCash: 0n, ownedUsdc: fixture.walletUsdc,
    payout: 0n, margin: 0n, realized: 0n, repaid: 0n, position: null,
    intent: null, openingSettled: false, fill: null, released: false, collateralLiquidated: false, journal: [],
  }
}

function requireStep(condition: unknown) {
  if (!condition) throw new Error('The previous confirmed balances do not allow this action.')
}

function demoPosition(intent: TradeInput, margin: bigint, entry: bigint, outcome: Outcome): Position {
  const notional = margin * BigInt(intent.leverage)
  const moveBps = outcome === 'profit' ? 1_000n : outcome === 'loss' ? -1_500n : -10_000n / BigInt(intent.leverage)
  const direction = intent.side === 'long' ? 1n : -1n
  return {
    side: intent.side, leverage: intent.leverage, entry, notional,
    mark: entry + mulBps(entry, moveBps * direction),
    unrealized: mulBps(notional, moveBps),
    maintenance: mulBps(notional, fixture.maintenanceBps),
  }
}

function stressedProceeds(ledger: Ledger) {
  return ledger.pledgedCollateral * fixture.stressedStockPrice / spyx
}

export function canLiquidateCollateral(ledger: Ledger) {
  return ledger.pledgedCollateral > 0n && ledger.debt > mulBps(stressedProceeds(ledger), fixture.liquidationBps)
}

export function applyEvent(previous: Ledger, event: LedgerEvent): Ledger {
  const ledger = { ...previous, revision: previous.revision + 1 }
  let note: string
  switch (event.step) {
    case 'pledge':
      requireStep(!ledger.intent && ledger.walletCollateral > 0n)
      requireStep(event.trade.amount >= 25n * usdc &&
        event.trade.amount <= ledger.walletCollateral * fixture.stockPrice / spyx / 5n &&
        (event.trade.side === 'long' || event.trade.side === 'short') &&
        (event.trade.leverage === 1 || event.trade.leverage === 2))
      ledger.pledgedCollateral = ledger.walletCollateral
      ledger.walletCollateral = 0n
      ledger.intent = { ...event.trade }
      note = '10 SPYx pledged to this demo session.'
      break
    case 'borrow':
      requireStep(ledger.pledgedCollateral > 0n && !ledger.principal && !ledger.released &&
        !ledger.openingSettled && event.amount === ledger.intent?.amount && event.interest === mulBps(event.amount, 50n))
      ledger.principal = event.amount
      ledger.debt = event.amount + event.interest
      ledger.tradeCash = event.amount
      note = 'USDC credited. Illustrative interest is included in the debt.'
      break
    case 'deposit':
      requireStep(!ledger.margin && ledger.tradeCash > 0n && ledger.debt > 0n && !ledger.openingSettled)
      ledger.margin = ledger.tradeCash
      ledger.tradeCash = 0n
      note = 'Only this session’s borrowed USDC funded margin.'
      break
    case 'open': {
      const intent = ledger.intent
      if (!intent || ledger.margin === 0n || ledger.openingSettled) throw new Error('Margin must be funded before opening.')
      requireStep(event.price > 0n && event.bound > 0n &&
        ['full', 'partial', 'none'].includes(event.fill) &&
        ['profit', 'loss', 'liquidation'].includes(event.outcome))
      const outsideBound = intent.side === 'long' ? event.price > event.bound : event.price < event.bound
      const fill = outsideBound ? 'none' : event.fill
      const committed = fill === 'full' ? ledger.margin : fill === 'partial' ? ledger.margin / 2n : 0n
      ledger.openingSettled = true
      ledger.fill = fill
      if (committed > 0n) ledger.position = demoPosition(intent, committed, event.price, event.outcome)
      note = fill === 'full' ? 'The full order filled.' : fill === 'partial'
        ? 'Half the order filled. Unused USDC remains in margin.'
        : 'No fill. Withdraw unused margin to repay the loan.'
      break
    }
    case 'close': {
      const position = ledger.position
      if (!position) throw new Error('No position to close.')
      const partial = event.partial && position.notional > 1n
      const realized = partial ? position.unrealized / 2n : position.unrealized
      ledger.realized += realized
      ledger.margin += realized
      ledger.position = partial ? {
        ...position, notional: position.notional - position.notional / 2n,
        unrealized: position.unrealized - realized, maintenance: position.maintenance - position.maintenance / 2n,
      } : null
      note = partial ? 'Partial reduce-only fill. Settlement paused until the rest closes.' : 'Reduce-only close fully filled.'
      break
    }
    case 'withdraw':
      requireStep(!ledger.position)
      ledger.tradeCash += ledger.margin
      ledger.margin = 0n
      ledger.openingSettled = true
      note = 'Confirmed available margin returned to session USDC.'
      break
    case 'repay': {
      requireStep(!ledger.position && ledger.margin === 0n && (ledger.principal > 0n || ledger.tradeCash > 0n))
      const result = repayment(ledger.debt, ledger.tradeCash)
      ledger.debt = result.debtRemaining
      ledger.repaid += result.paid
      ledger.tradeCash = 0n
      ledger.payout += result.cashRemaining
      ledger.openingSettled = true
      note = ledger.debt > 0n ? 'Trade cash applied. Remaining debt keeps collateral pledged.' : 'Debt cleared. Excess USDC returned to the user.'
      break
    }
    case 'manualRepay': {
      requireStep(ledger.debt > 0n && ledger.ownedUsdc > 0n && !ledger.position && ledger.margin === 0n && ledger.tradeCash === 0n)
      const paid = min(ledger.debt, ledger.ownedUsdc)
      ledger.ownedUsdc -= paid
      ledger.debt -= paid
      ledger.repaid += paid
      ledger.openingSettled = true
      note = ledger.debt > 0n ? 'Wallet balance applied. Debt remains.' : 'Wallet USDC cleared the remaining debt.'
      break
    }
    case 'release':
      requireStep(!ledger.debt && !ledger.position && !ledger.margin && ledger.pledgedCollateral > 0n)
      ledger.walletCollateral += ledger.pledgedCollateral
      ledger.pledgedCollateral = 0n
      ledger.released = true
      note = 'All pledged SPYx returned to the wallet.'
      break
    case 'liquidateCollateral': {
      requireStep(canLiquidateCollateral(ledger))
      const result = repayment(ledger.debt, stressedProceeds(ledger))
      ledger.pledgedCollateral = 0n
      ledger.debt = result.debtRemaining
      ledger.repaid += result.paid
      ledger.payout += result.cashRemaining
      ledger.collateralLiquidated = true
      ledger.openingSettled = true
      note = 'Demo stock shock sold pledged SPYx and applied proceeds to the debt. Perp margin was unchanged.'
      break
    }
    case 'liquidate': {
      const position = ledger.position
      if (!position) throw new Error('A position is required for the liquidation fixture.')
      ledger.realized += position.unrealized
      ledger.margin += position.unrealized
      ledger.position = null
      note = 'Simulated perp liquidation. The lending debt is still outstanding.'
      break
    }
  }
  requireStep(ledger.margin >= 0n && ledger.tradeCash >= 0n && ledger.debt >= 0n)
  return { ...ledger, journal: [...ledger.journal, { step: event.step, revision: ledger.revision, note }] }
}
