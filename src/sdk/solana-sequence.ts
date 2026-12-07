export interface ConfirmedSolanaState {
  exclusiveAccounts: boolean
  confirmation: 'confirmed' | 'unknown'
  collateralPledged: bigint
  outstandingDebt: bigint
  borrowedUsdc: bigint
  sessionUsdc: bigint
  sessionMargin: bigint
  positionLots: bigint
  orderCheck: 'pending' | 'no-fill' | 'filled'
}

type NextAction =
  | { kind: 'pledge' | 'borrow' | 'open' | 'release' | 'reconcile' | 'complete' }
  | { kind: 'depositMargin' | 'withdrawMargin' | 'repay' | 'residualDebt'; amount: bigint }
  | { kind: 'closeReduceOnly'; side: 'buy' | 'sell'; lots: bigint }

export function nextSolanaAction(state: ConfirmedSolanaState, intent: 'open' | 'settle'): NextAction {
  if (!state.exclusiveAccounts) throw new Error('Solana steps require an exclusive obligation, trader and funding accounts.')
  if (state.confirmation === 'unknown') return { kind: 'reconcile' }
  const { collateralPledged, outstandingDebt, borrowedUsdc, sessionUsdc, sessionMargin, positionLots, orderCheck } = state
  if ([collateralPledged, outstandingDebt, borrowedUsdc, sessionUsdc, sessionMargin].some(value => value < 0n)) {
    throw new Error('Confirmed balances must be non-negative.')
  }
  if (intent === 'open' && orderCheck === 'pending') {
    if (!collateralPledged && !borrowedUsdc && !outstandingDebt) return { kind: 'pledge' }
    if (!outstandingDebt && !borrowedUsdc) return { kind: 'borrow' }
    if (!sessionMargin && sessionUsdc && borrowedUsdc && outstandingDebt) {
      return { kind: 'depositMargin', amount: sessionUsdc < borrowedUsdc ? sessionUsdc : borrowedUsdc }
    }
    if (sessionMargin && !positionLots) return { kind: 'open' }
    return { kind: 'complete' }
  }
  if (intent === 'open' && orderCheck === 'filled' && positionLots) return { kind: 'complete' }
  if (positionLots) return { kind: 'closeReduceOnly', side: positionLots > 0n ? 'sell' : 'buy',
    lots: positionLots > 0n ? positionLots : -positionLots }
  if (sessionMargin) return { kind: 'withdrawMargin', amount: sessionMargin }
  if (outstandingDebt && sessionUsdc) return { kind: 'repay', amount: sessionUsdc < outstandingDebt ? sessionUsdc : outstandingDebt }
  if (outstandingDebt) return { kind: 'residualDebt', amount: outstandingDebt }
  if (collateralPledged) return { kind: 'release' }
  return { kind: 'complete' }
}
