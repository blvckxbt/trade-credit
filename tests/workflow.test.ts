import { describe, expect, it } from 'vitest'
import { createDemo } from '../src/integrations/demo/index.ts'
import { parseUsdc, repayment, spyx, usdc } from '../src/sdk/index.ts'

const units = (amount: number) => BigInt(amount) * usdc
const input = { amount: units(1000), side: 'long', leverage: 2 } as const
const approved = () => true
type Demo = ReturnType<typeof createDemo>

function open({ sdk }: Demo, trade = input) {
  return sdk.execute(sdk.prepareTrade(sdk.getCreditQuote(trade)), approved)
}

function close({ sdk }: Demo) {
  return sdk.execute(sdk.prepareCloseAndRepay(), approved)
}

describe('quote policy', () => {
  it('uses six-decimal integer parsing and rejects ambiguous or over-precise input', () => {
    expect(parseUsdc('25.000001')).toBe(25_000_001n)
    for (const amount of ['1e3', '-100', '20.0000001', 'Infinity', '1,000']) expect(parseUsdc(amount)).toBeNull()
  })

  it('caps at 20% and supports 1× short with a lower execution bound', async () => {
    const demo = createDemo()
    const quote = demo.sdk.getCreditQuote({ ...input, side: 'short', leverage: 1 })
    expect(quote.limit).toBe(units(1000))
    expect(quote.notional).toBe(units(1000))
    expect(quote.priceBound).toBe(units(99))
    expect(quote.openingFee + quote.networkFee + quote.funding).toBe(0n)
    expect(quote.interest).toBe(units(5))
    const result = await demo.sdk.execute(demo.sdk.prepareTrade(quote), approved)
    expect(result.ledger.position?.mark).toBe(units(90))
  })

  it('uses the smallest liquidity/fee or protocol constraint and rounds down', () => {
    const { sdk } = createDemo({ reserve: { headroom: units(800), liquidity: units(600), originationFeeBps: 100n } })
    const quote = sdk.getCreditQuote({ ...input, amount: units(500) })
    expect(quote.limit).toBe(594_059_405n)
    expect(quote.openingFee).toBe(units(5))
    expect(sdk.getCreditQuote({ ...input, amount: quote.limit }).limit).toBe(quote.limit)
    expect(() => sdk.getCreditQuote({ ...input, amount: quote.limit + 1n })).toThrow(/credit limit/)
  })

  it('blocks over-limit, below-minimum and insufficient collateral orders', () => {
    const { sdk } = createDemo()
    expect(() => sdk.getCreditQuote({ ...input, amount: units(1001) })).toThrow(/credit limit/)
    expect(() => sdk.getCreditQuote({ ...input, amount: units(24) })).toThrow(/at least 25/)
    expect(() => createDemo({ reserve: { walletCollateral: spyx } }).sdk.getCreditQuote(input)).toThrow(/credit limit/)
  })

  it('blocks unknown, stale and future inputs', () => {
    const cases: Parameters<typeof createDemo>[0][] = [
      { reserve: { oracleFresh: false } }, { reserve: { liquidity: null } },
      { market: { price: null } }, { reserve: { borrowAprBps: null } },
      { now: () => 40_000, reserve: { asOf: 10_000 } },
      { now: () => 40_000, reserve: { asOf: 40_001 } },
    ]
    for (const config of cases) expect(() => createDemo(config).sdk.getCreditQuote(input)).toThrow(/Fresh/)
  })

  it('blocks opening with unrelated debt or margin even if other fields are fresh', () => {
    expect(() => createDemo({ reserve: { unrelatedDebt: true } }).sdk.getCreditQuote(input)).toThrow(/exclusively/)
    expect(() => createDemo({ market: { unrelatedMargin: true } }).sdk.getCreditQuote(input)).toThrow(/exclusively/)
  })

  it('checks time after confirmation and preserves the original state when a quote expires', async () => {
    let time = 0
    const { sdk } = createDemo({ now: () => time })
    const quote = sdk.getCreditQuote(input)
    const plan = sdk.prepareTrade(quote)
    await expect(sdk.execute(plan, () => { time = 31_000; return true })).rejects.toThrow(/expired/)
    expect(sdk.getSessionStatus().ledger.revision).toBe(0)
  })

  it('prevents a plan from a different wallet or network from executing', async () => {
    const demo = createDemo()
    const plan = demo.sdk.prepareTrade(demo.sdk.getCreditQuote(input))
    await expect(demo.sdk.execute({ ...plan, scope: { ...plan.scope, wallet: 'Other wallet' } }, approved)).rejects.toThrow(/changed/)
    expect(demo.sdk.getSessionStatus().ledger.revision).toBe(0)
  })
})

describe('settlement and recovery', () => {
  it('releases 10 SPYx after 1,005 USDC repayment with 195 USDC returned', async () => {
    const demo = createDemo()
    const opened = await open(demo)
    expect(opened.ledger.margin).toBe(units(1000))
    expect(opened.ledger.position?.notional).toBe(units(2000))
    expect(opened.ledger.position?.unrealized).toBe(units(200))
    expect(() => demo.sdk.prepareRecovery('release')).toThrow(/Clear the debt/)
    const { ledger } = await close(demo)
    expect([ledger.realized, ledger.repaid, ledger.debt, ledger.payout]).toEqual([200, 1005, 0, 195].map(units))
    expect(ledger.pledgedCollateral).toBe(10n * spyx)
    const released = await demo.sdk.execute(demo.sdk.prepareRecovery('release'), approved)
    expect(released.ledger.walletCollateral).toBe(10n * spyx)
    expect(released.ledger.pledgedCollateral).toBe(0n)
  })

  it('leaves 305 USDC debt and lets the user repay from their separate wallet balance', async () => {
    const demo = createDemo()
    demo.configure({ outcome: 'loss', fill: 'full', interrupt: 'none' })
    await open(demo)
    const { ledger } = await close(demo)
    expect([ledger.realized, ledger.repaid, ledger.debt, ledger.payout]).toEqual([-300, 700, 305, 0].map(units))
    expect(() => demo.sdk.prepareRecovery('release')).toThrow()
    expect(() => demo.sdk.prepareCloseAndRepay()).toThrow()
    const repaid = await demo.sdk.execute(demo.sdk.prepareRecovery('manualRepay'), approved)
    expect(repaid.ledger.ownedUsdc).toBe(units(195))
    expect(repaid.ledger.debt).toBe(0n)
  })

  it.each(['none', 'partial'] as const)('settles a %s opening fill without inventing notional', async fill => {
    const demo = createDemo()
    demo.configure({ outcome: 'profit', fill, interrupt: 'none' })
    const { ledger } = await open(demo)
    expect(ledger.fill).toBe(fill)
    expect(ledger.position?.notional ?? 0n).toBe(fill === 'partial' ? units(1000) : 0n)
    const result = await close(demo)
    expect(result.ledger.debt).toBe(fill === 'none' ? units(5) : 0n)
    expect(result.ledger.payout).toBe(fill === 'none' ? 0n : units(95))
  })

  it('treats a price beyond the reviewed bound as no fill', async () => {
    const result = await open(createDemo({ executionPrice: units(102) }))
    expect(result.ledger.fill).toBe('none')
    expect(result.ledger.position).toBeNull()
    expect(result.ledger.margin).toBe(units(1000))
  })

  it('cancels the review without mutating the ledger', async () => {
    const { sdk } = createDemo()
    const result = await sdk.execute(sdk.prepareTrade(sdk.getCreditQuote(input)), () => false)
    expect(result.result).toBe('rejected')
    expect(result.ledger.journal).toEqual([])
  })

  it.each(['reject-deposit', 'fail-order'] as const)('resumes after %s without duplicate borrowing', async interrupt => {
    const demo = createDemo()
    demo.configure({ outcome: 'profit', fill: 'full', interrupt })
    const interrupted = await open(demo)
    expect(interrupted.result).toBe(interrupt === 'reject-deposit' ? 'rejected' : 'failed')
    expect(interrupted.ledger.debt).toBe(units(1005))
    const finished = await open(demo)
    expect(finished.ledger.position).toBeTruthy()
    expect(finished.ledger.journal.filter(event => event.step === 'borrow')).toHaveLength(1)
  })

  it('replays a timeout after reload and shows the borrow only after reconciliation', async () => {
    let checkpoint = ''
    const demo = createDemo({ save: value => { checkpoint = value } })
    demo.configure({ outcome: 'profit', fill: 'full', interrupt: 'timeout-borrow' })
    const result = await open(demo)
    expect(result.result).toBe('unknown')
    expect(result.ledger.debt).toBe(0n)
    const restored = createDemo({ checkpoint })
    expect(restored.sdk.getSessionStatus().needsReconcile).toBe(true)
    expect(() => restored.sdk.getCreditQuote(input)).toThrow(/Reconcile/)
    expect(restored.sdk.reconcileSession().ledger.debt).toBe(units(1005))
    expect((await open(restored)).ledger.journal.filter(event => event.step === 'borrow')).toHaveLength(1)
  })

  it('serializes approvals and rejects a double click or stale plan', async () => {
    const { sdk } = createDemo()
    const plan = sdk.prepareTrade(sdk.getCreditQuote(input))
    let approve!: (ok: boolean) => void
    const operation = sdk.execute(plan, () => new Promise(resolve => { approve = resolve }))
    await expect(sdk.execute(plan, approved)).rejects.toThrow(/already in progress/)
    approve(true)
    expect((await operation).result).toBe('confirmed')
    await expect(sdk.execute(plan, approved)).rejects.toThrow(/changed/)
  })

  it('pauses after a partial close and applies proceeds only after the remaining position closes', async () => {
    const demo = createDemo()
    await open(demo)
    demo.configure({ outcome: 'profit', fill: 'full', interrupt: 'partial-close' })
    const partial = await close(demo)
    expect(partial.result).toBe('partial')
    expect(partial.ledger.position?.notional).toBe(units(1000))
    expect(partial.ledger.repaid).toBe(0n)
    expect((await close(demo)).ledger.payout).toBe(units(195))
  })

  it.each(['fail-repay', 'fail-withdraw'] as const)('recovers confirmed balances after %s', async interrupt => {
    const demo = createDemo()
    await open(demo)
    demo.configure({ outcome: 'profit', fill: 'full', interrupt })
    const broken = await close(demo)
    expect(broken.result).toBe('failed')
    expect(broken.ledger.position).toBeNull()
    expect(broken.ledger.margin + broken.ledger.tradeCash).toBe(units(1200))
    expect((await close(demo)).ledger.payout).toBe(units(195))
  })

  it('preserves the full lending balance through a simulated wipeout of perp margin', async () => {
    const demo = createDemo()
    demo.configure({ outcome: 'liquidation', fill: 'full', interrupt: 'none' })
    await open(demo)
    demo.liquidate()
    const { ledger } = await close(demo)
    expect(ledger.debt).toBe(units(1005))
    expect(ledger.margin).toBe(0n)
    expect(ledger.pledgedCollateral).toBe(10n * spyx)
  })

  it('applies collateral liquidation proceeds independently of perp margin', async () => {
    const demo = createDemo()
    demo.configure({ outcome: 'loss', fill: 'full', interrupt: 'none' })
    await open(demo)
    demo.liquidateCollateral()
    const { ledger } = demo.sdk.getSessionStatus()
    expect(ledger.debt).toBe(units(505))
    expect(ledger.pledgedCollateral).toBe(0n)
    expect(ledger.position?.notional).toBe(units(2000))
    expect(ledger.margin).toBe(units(1000))
    expect((await close(demo)).ledger.payout).toBe(units(195))
    expect(() => demo.sdk.prepareRecovery('release')).toThrow()
  })

  it('rounds neither partial debt nor cash across whole USDC units', () => {
    expect(repayment(10n, 7n)).toEqual({ paid: 7n, debtRemaining: 3n, cashRemaining: 0n })
    expect(repayment(7n, 10n)).toEqual({ paid: 7n, debtRemaining: 0n, cashRemaining: 3n })
  })
})
