export type SandboxStage = 'uninitialized' | 'ready' | 'open' | 'residual_debt' | 'completed'
export type SandboxScenario = 'profit' | 'loss'

export type SandboxBalances = {
  walletAddress: string
  obligationAddress: string
  phoenixTraderAddress: string
  spyxRaw: string
  spyxDisplay: string
  pledgedSpyxRaw: string
  pledgedSpyxDisplay: string
  usdcRaw: string
  usdcDisplay: string
  solLamports: string
  solDisplay: string
  kaminoDebtRaw: string
  kaminoDebtDisplay: string
  phoenixMarginRaw: string
  phoenixMarginDisplay: string
  phoenixPositionLots: string
  phoenixPositionDisplay: string
  slot: string
  cooldownUntilSlot: string | null
  cooldownActive: boolean
  kaminoOraclePriceUsd: string | null
  kaminoLiquidationLtvPct: number | null
  kaminoLtvPct: string | null
  residualTopUpDisplay: string | null
  tradeProceedsDisplay: string | null
  realizedPnlDisplay: string | null
  netProfitUsdcDisplay: string | null
  gasSpentSolDisplay: string | null
}

export type SandboxStepRecord = {
  step: string
  title: string
  protocol: 'Kamino + Phoenix' | 'Phoenix' | 'Kamino' | 'LiteSVM'
  result: string
  bytes?: number
  units?: string
  logs?: string[]
  before?: unknown
  after?: unknown
  note?: string
}

export type SandboxState = {
  sessionId: string
  scenario: SandboxScenario
  stage: SandboxStage
  rpcHost: string
  balances: SandboxBalances | null
  steps: SandboxStepRecord[]
  error?: string
}
