import assert from 'node:assert/strict'
import { createDemo } from '../../src/integrations/demo/index.ts'
import { usdc } from '../../src/sdk/index.ts'

const demos = [
  { outcome: 'profit', repaid: 1_005n, debt: 0n, payout: 195n },
  { outcome: 'loss', repaid: 700n, debt: 305n, payout: 0n },
] as const

for (const expected of demos) {
  const { sdk, configure } = createDemo()
  configure({ outcome: expected.outcome, fill: 'full', interrupt: 'none' })
  const quote = sdk.getCreditQuote({ side: 'long', leverage: 2, amount: 1_000n * usdc })
  const opened = await sdk.execute(sdk.prepareTrade(quote), () => true)
  assert.equal(opened.ledger.position?.notional, 2_000n * usdc)
  const { ledger } = await sdk.execute(sdk.prepareCloseAndRepay(), () => true)
  assert.equal(ledger.repaid, expected.repaid * usdc)
  assert.equal(ledger.debt, expected.debt * usdc)
  assert.equal(ledger.payout, expected.payout * usdc)
  console.log(`DEMO ${expected.outcome}: repaid ${ledger.repaid / usdc} USDC · debt ${ledger.debt / usdc} USDC · payout ${ledger.payout / usdc} USDC`)
}
