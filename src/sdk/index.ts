import { bps, min, mulBps, repayment, spyx, usdc } from './money.ts'
import type {
  Command, CreditQuote, DemoScope, Ledger, LendingAdapter, PerpsAdapter, JournalEntry, TradeInput, TxEngine, WorkflowPlan,
} from './types.ts'

export type * from './types.ts'
export { parseUsdc, repayment, spyx, usdc } from './money.ts'

export const demoPolicy = {
  targetLtv: 2_000n,
  maxLtv: 2_500n,
  boundBps: 100n,
  ttlMs: 30_000,
  interestBps: 50n,
}

export const stepLabels: Record<JournalEntry['step'], string> = {
  pledge: 'Pledge SPYx',
  borrow: 'Borrow USDC',
  deposit: 'Fund SOL perp margin',
  open: 'Submit bounded order',
  close: 'Close reduce-only',
  withdraw: 'Withdraw available USDC',
  repay: 'Repay from trade balance',
  manualRepay: 'Repay with wallet USDC',
  release: 'Release SPYx',
  liquidate: 'Simulated perp liquidation',
  liquidateCollateral: 'Simulated collateral liquidation',
}

export function sameScope(a: DemoScope, b: DemoScope): boolean {
  return a.mode === b.mode && a.network === b.network && a.wallet === b.wallet && a.session === b.session
}

function sameTrade(a: TradeInput, b: TradeInput) {
  return a.amount === b.amount && a.side === b.side && a.leverage === b.leverage
}

export function createTradeCredit({
  scope, lending, perps, engine, now = Date.now, policy = demoPolicy,
}: {
  scope: DemoScope
  lending: LendingAdapter
  perps: PerpsAdapter
  engine: TxEngine
  now?: () => number
  policy?: typeof demoPolicy
}) {
  if (scope.mode !== 'demo' || scope.network !== 'offline') throw new Error('This build supports offline demo sessions only.')
  let busy = false

  function getSessionStatus() {
    const status = engine.status()
    if (!sameScope(status.ledger.scope, scope)) throw new Error('The active account or network changed.')
    return status
  }

  function getCreditQuote(input: TradeInput): CreditQuote {
    const { ledger, needsReconcile } = getSessionStatus()
    if (needsReconcile) throw new Error('Reconcile the pending step before requesting another trade.')
    const reserve = lending.getReserve()
    const market = perps.getMarket()
    if (!sameScope(reserve.scope, scope) || !sameScope(market.scope, scope) || reserve.unrelatedDebt || market.unrelatedMargin) {
      throw new Error('The lending obligation and margin account must belong exclusively to this session.')
    }
    const currentTime = now()
    const asOf = Math.min(reserve.asOf, market.asOf)
    if (!reserve.oracleFresh || asOf + policy.ttlMs <= currentTime || Math.max(reserve.asOf, market.asOf) > currentTime ||
      reserve.collateralPrice === null || reserve.collateralPrice <= 0n ||
      reserve.liquidity === null || reserve.headroom === null || reserve.liquidity < 0n || reserve.headroom < 0n ||
      market.price === null || market.price <= 0n || market.minimumMargin <= 0n ||
      reserve.borrowAprBps === null || reserve.originationFeeBps < 0n || market.tradeFeeBps < 0n) {
      throw new Error('Fresh reserve, oracle and market data are required.')
    }
    if (input.side !== 'long' && input.side !== 'short') throw new Error('Choose a trade direction.')
    if (input.leverage !== 1 && input.leverage !== 2) throw new Error('Leverage must be 1× or 2×.')
    if (ledger.intent && !sameTrade(ledger.intent, input)) throw new Error('Resume with the original terms or unwind first.')
    const collateral = reserve.pledgedCollateral || reserve.walletCollateral
    const collateralValue = collateral * reserve.collateralPrice / spyx
    const hardLimit = min(reserve.headroom, reserve.liquidity, mulBps(collateralValue, policy.maxLtv))
    const netOfOriginationFee = hardLimit * bps / (bps + reserve.originationFeeBps)
    const limit = min(netOfOriginationFee, mulBps(collateralValue, policy.targetLtv))
    if (input.amount < market.minimumMargin || input.amount > limit) {
      throw new Error('Enter at least 25 USDC and stay within the current credit limit.')
    }
    const boundDelta = mulBps(market.price, policy.boundBps)
    const notional = input.amount * BigInt(input.leverage)
    return {
      scope, input: { ...input }, source: 'synthetic fixture', revision: ledger.revision, asOf,
      expiresAt: asOf + policy.ttlMs, collateralValue, limit, notional, price: market.price,
      ltvBps: input.amount * bps / collateralValue,
      priceBound: input.side === 'long' ? market.price + boundDelta : market.price - boundDelta,
      borrowAprBps: reserve.borrowAprBps, openingFee: mulBps(input.amount, reserve.originationFeeBps) +
        mulBps(notional, market.tradeFeeBps), interest: mulBps(input.amount, policy.interestBps),
      funding: market.funding, networkFee: 0n,
    }
  }

  function plan(ledger: Ledger, commands: Command[], risk: string, recovery: string): WorkflowPlan {
    return { scope, revision: ledger.revision, atomic: false, approvals: ['demo confirmation'], commands, risk, recovery }
  }

  function clearedLedger() {
    const { ledger, needsReconcile } = getSessionStatus()
    if (needsReconcile) throw new Error('Reconcile the pending step before continuing.')
    return ledger
  }

  function prepareTrade(quote: CreditQuote) {
    const ledger = clearedLedger()
    if (!sameScope(quote.scope, scope) || quote.revision !== ledger.revision || now() >= quote.expiresAt) {
      throw new Error('Quote expired or the session changed. Request a fresh quote.')
    }
    if (ledger.openingSettled || ledger.released || ledger.collateralLiquidated || ledger.repaid > 0n) {
      throw new Error('Settle this session before opening another trade.')
    }
    const fresh = getCreditQuote(quote.input)
    if (fresh.priceBound !== quote.priceBound || fresh.openingFee !== quote.openingFee ||
      fresh.interest !== quote.interest || fresh.funding !== quote.funding || fresh.limit !== quote.limit) {
      throw new Error('Quote terms changed. Review a new quote.')
    }
    const commands: Command[] = []
    if (!ledger.pledgedCollateral) commands.push({ step: 'pledge', quote: fresh })
    if (!ledger.principal) commands.push({ step: 'borrow', quote: fresh })
    if (!ledger.margin) commands.push({ step: 'deposit', quote: fresh })
    commands.push({ step: 'open', quote: fresh })
    return plan(ledger, commands, 'SPYx is pledged. Trading losses can leave USDC debt outstanding.',
      'Resume with the same terms, or unwind confirmed steps. An order may fill only in part.')
  }

  function prepareCloseAndRepay() {
    const ledger = clearedLedger()
    const commands: Command[] = []
    if (ledger.position) commands.push({ step: 'close' })
    if (ledger.margin > 0n || ledger.position) commands.push({ step: 'withdraw' })
    const lastAction = ledger.journal.at(-1)?.step
    const debtReadyToSettle = ledger.debt > 0n && lastAction !== 'repay' && lastAction !== 'manualRepay'
    if (ledger.tradeCash > 0n || ledger.margin > 0n || ledger.position || debtReadyToSettle) {
      commands.push({ step: 'repay' })
    }
    if (commands.length === 0) throw new Error('There is no margin or trade cash to settle.')
    return plan(ledger, commands, 'Repayment uses confirmed USDC. A partial close pauses settlement. Any unpaid debt keeps SPYx pledged.',
      'Finish closing the position or repay the difference with wallet USDC.')
  }

  function prepareRecovery(step: 'manualRepay' | 'release') {
    const ledger = clearedLedger()
    if (step === 'manualRepay' && (ledger.position || ledger.margin > 0n || ledger.tradeCash > 0n ||
      ledger.debt <= 0n || ledger.ownedUsdc <= 0n)) throw new Error('Settle trade funds first, then repay remaining debt with wallet USDC.')
    if (step === 'release' && (ledger.debt > 0n || ledger.position || ledger.margin > 0n || ledger.pledgedCollateral <= 0n)) {
      throw new Error('Clear the debt and margin before releasing SPYx.')
    }
    return plan(ledger, [{ step }], step === 'manualRepay' ? 'This uses your simulated wallet USDC.' : 'The debt is settled.',
      'Reconcile the confirmed balance before retrying.')
  }

  function estimateClose() {
    const { ledger } = getSessionStatus()
    const equity = ledger.margin + (ledger.position?.unrealized ?? 0n)
    const available = ledger.tradeCash + (equity > 0n ? equity : 0n)
    return { available, ...repayment(ledger.debt, available) }
  }

  async function execute(proposal: WorkflowPlan, approve: () => boolean | Promise<boolean>) {
    if (busy) throw new Error('An operation is already in progress.')
    busy = true
    try {
      const ledger = clearedLedger()
      if (!sameScope(proposal.scope, scope) || ledger.revision !== proposal.revision) {
        throw new Error('The session changed. Review a fresh plan.')
      }
      const firstCommand = proposal.commands[0]
      if (!firstCommand) throw new Error('The plan requires at least one action.')
      const quote = firstCommand.quote
      let fresh = firstCommand.step === 'manualRepay' || firstCommand.step === 'release'
        ? prepareRecovery(firstCommand.step)
        : quote ? prepareTrade(quote) : prepareCloseAndRepay()
      if (fresh.commands.map(({ step }) => step).join() !== proposal.commands.map(({ step }) => step).join()) {
        throw new Error('The reviewed actions no longer match the session.')
      }
      if (!await approve()) return { result: 'rejected' as const, ...getSessionStatus() }
      if (clearedLedger().revision !== ledger.revision) throw new Error('The session changed during confirmation.')
      if (quote) fresh = prepareTrade(quote)
      for (const command of fresh.commands) {
        const previous = getSessionStatus().ledger
        const result = engine.submit(scope, previous.revision, command)
        const status = getSessionStatus()
        if (result !== 'confirmed') return { result, ...status }
        if (command.step === 'close' && status.ledger.position) return { result: 'partial' as const, ...status }
      }
      return { result: 'confirmed' as const, ...getSessionStatus() }
    } finally {
      busy = false
    }
  }

  function reconcileSession() {
    getSessionStatus()
    engine.reconcile(scope)
    return getSessionStatus()
  }

  return { getCreditQuote, prepareTrade, prepareCloseAndRepay, prepareRecovery, getSessionStatus, reconcileSession, execute, estimateClose }
}

export const minimumDemoMargin = 25n * usdc

export { nextSolanaAction } from './solana-sequence.ts'
export type { ConfirmedSolanaState } from './solana-sequence.ts'
