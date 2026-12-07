export type Side = 'long' | 'short'
export type Leverage = 1 | 2
export type Fill = 'full' | 'partial' | 'none'
export type Outcome = 'profit' | 'loss' | 'liquidation'
export type Step = 'pledge' | 'borrow' | 'deposit' | 'open' | 'close' | 'withdraw' | 'repay' | 'manualRepay' | 'release'

export interface DemoScope {
  mode: 'demo'
  network: 'offline'
  wallet: string
  session: string
}

export interface TradeInput {
  amount: bigint
  side: Side
  leverage: Leverage
}

export interface ReserveSnapshot {
  scope: DemoScope
  asOf: number
  walletCollateral: bigint
  pledgedCollateral: bigint
  collateralPrice: bigint | null
  liquidity: bigint | null
  headroom: bigint | null
  oracleFresh: boolean
  liquidationBps: bigint
  borrowAprBps: bigint | null
  originationFeeBps: bigint
  unrelatedDebt: boolean
}

export interface MarketSnapshot {
  scope: DemoScope
  asOf: number
  price: bigint | null
  minimumMargin: bigint
  tradeFeeBps: bigint
  funding: bigint
  unrelatedMargin: boolean
}

export interface CreditQuote {
  scope: DemoScope
  source: 'synthetic fixture'
  revision: number
  asOf: number
  expiresAt: number
  collateralValue: bigint
  limit: bigint
  ltvBps: bigint
  input: TradeInput
  notional: bigint
  price: bigint
  priceBound: bigint
  borrowAprBps: bigint | null
  openingFee: bigint
  funding: bigint
  interest: bigint
  networkFee: bigint
}

export interface Position {
  side: Side
  leverage: Leverage
  notional: bigint
  entry: bigint
  mark: bigint
  unrealized: bigint
  maintenance: bigint
}

export interface JournalEntry {
  step: Step | 'liquidate' | 'liquidateCollateral'
  revision: number
  note: string
}

export interface Ledger {
  scope: DemoScope
  revision: number
  walletCollateral: bigint
  pledgedCollateral: bigint
  principal: bigint
  debt: bigint
  tradeCash: bigint
  ownedUsdc: bigint
  payout: bigint
  margin: bigint
  realized: bigint
  repaid: bigint
  position: Position | null
  intent: TradeInput | null
  openingSettled: boolean
  fill: Fill | null
  released: boolean
  collateralLiquidated: boolean
  journal: JournalEntry[]
}

export interface Command {
  step: Step
  quote?: CreditQuote
}

export interface WorkflowPlan {
  scope: DemoScope
  revision: number
  atomic: false
  approvals: readonly ['demo confirmation']
  commands: readonly Command[]
  risk: string
  recovery: string
}

export interface LendingAdapter {
  getReserve(): ReserveSnapshot
}

export interface PerpsAdapter {
  getMarket(): MarketSnapshot
}

export interface TxEngine {
  status(): { ledger: Ledger; needsReconcile: boolean }
  submit(scope: DemoScope, revision: number, command: Command): 'confirmed' | 'rejected' | 'failed' | 'unknown'
  reconcile(scope: DemoScope): void
}
