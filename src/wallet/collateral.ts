import type { Holding } from './types.ts'

export const SPYX_MINT = 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W'

export type CollateralAvailability = {
  badge: string
  tone: 'verified' | 'neutral' | 'risk'
  detail: string
}

export function collateralAvailability(holding: Holding): CollateralAvailability {
  if (holding.frozenAccounts > 0 && holding.frozenAccounts >= holding.accounts) {
    return {
      badge: 'Frozen · Unavailable',
      tone: 'risk',
      detail: 'Token account is frozen on Solana and cannot be pledged as collateral.',
    }
  }
  if (holding.frozenAccounts > 0) {
    return {
      badge: 'Partially frozen',
      tone: 'risk',
      detail: 'Includes frozen token account(s); frozen units cannot be pledged.',
    }
  }
  if (holding.mint === SPYX_MINT) {
    return {
      badge: 'Verified reserve · Read only',
      tone: 'verified',
      detail: 'SPYx reserve verified in Kamino xStocks Market (73% max LTV snapshot). Mainnet deposit is not enabled.',
    }
  }
  return {
    badge: 'xStock held · Not wired',
    tone: 'neutral',
    detail: 'Verified issuer xStock on Solana mainnet. Kamino reserve is not wired in this prototype; mainnet deposit is not enabled.',
  }
}

export function summarizeCollateral(holdings: readonly Holding[]) {
  let verifiedReserve = 0
  let unwired = 0
  let frozen = 0
  for (const holding of holdings) {
    const status = collateralAvailability(holding)
    if (status.tone === 'verified') verifiedReserve++
    else if (status.tone === 'risk') frozen++
    else unwired++
  }
  return { total: holdings.length, verifiedReserve, unwired, frozen }
}
