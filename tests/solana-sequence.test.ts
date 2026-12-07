import { expect, test } from 'vitest'
import { nextSolanaAction } from '../src/sdk/index.ts'
import type { ConfirmedSolanaState } from '../src/sdk/index.ts'

const starting: ConfirmedSolanaState = {
  exclusiveAccounts: true, confirmation: 'confirmed', collateralPledged: 0n,
  outstandingDebt: 0n, borrowedUsdc: 0n, sessionUsdc: 0n, sessionMargin: 0n, positionLots: 0n, orderCheck: 'pending',
}

test('builds the next step from confirmed balances and never retries an unknown borrow', () => {
  expect(nextSolanaAction(starting, 'open')).toEqual({ kind: 'pledge' })
  const pledged = { ...starting, collateralPledged: 10n }
  expect(nextSolanaAction(pledged, 'open')).toEqual({ kind: 'borrow' })
  expect(nextSolanaAction({ ...pledged, confirmation: 'unknown' }, 'open')).toEqual({ kind: 'reconcile' })
  const borrowed = { ...pledged, borrowedUsdc: 100n, sessionUsdc: 120n, outstandingDebt: 101n }
  expect(nextSolanaAction(borrowed, 'open')).toEqual({ kind: 'depositMargin', amount: 100n })
  expect(nextSolanaAction({ ...borrowed, sessionUsdc: 0n, outstandingDebt: 0n }, 'open')).toEqual({ kind: 'complete' })
})

test('uses actual fill direction and only confirmed session proceeds to settle', () => {
  const funded = { ...starting, collateralPledged: 10n, outstandingDebt: 100n, borrowedUsdc: 100n, sessionMargin: 80n }
  expect(nextSolanaAction({ ...funded, positionLots: -13n }, 'settle')).toEqual({ kind: 'closeReduceOnly', side: 'buy', lots: 13n })
  expect(nextSolanaAction({ ...funded, orderCheck: 'no-fill' }, 'open')).toEqual({ kind: 'withdrawMargin', amount: 80n })
  const withdrawn = { ...funded, sessionMargin: 0n, sessionUsdc: 80n }
  expect(nextSolanaAction(withdrawn, 'settle')).toEqual({ kind: 'repay', amount: 80n })
  expect(nextSolanaAction({ ...withdrawn, outstandingDebt: 20n, sessionUsdc: 0n }, 'settle')).toEqual({ kind: 'residualDebt', amount: 20n })
  expect(nextSolanaAction({ ...withdrawn, outstandingDebt: 0n }, 'settle')).toEqual({ kind: 'release' })
  expect(() => nextSolanaAction({ ...funded, exclusiveAccounts: false }, 'settle')).toThrow(/exclusive/)
})
