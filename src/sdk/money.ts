export const usdc = 1_000_000n
export const spyx = 100_000_000n
export const bps = 10_000n

export function parseUsdc(value: string): bigint | null {
  const match = /^(\d{1,9})(?:\.(\d{0,6}))?$/.exec(value.trim())
  if (!match) return null
  return BigInt(match[1]) * usdc + BigInt((match[2] ?? '').padEnd(6, '0'))
}

export function min(...values: bigint[]): bigint {
  return values.reduce((a, b) => a < b ? a : b)
}

export function mulBps(value: bigint, rate: bigint): bigint {
  return value * rate / bps
}

export function repayment(debt: bigint, available: bigint) {
  const paid = min(debt, available)
  return { paid, debtRemaining: debt - paid, cashRemaining: available - paid }
}
