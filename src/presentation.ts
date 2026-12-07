export function decimal(value: bigint, decimals = 6, precision = 2): string {
  const scale = 10n ** BigInt(decimals)
  const displayScale = 10n ** BigInt(precision)
  const absolute = value < 0n ? -value : value
  const rounded = (absolute * displayScale + scale / 2n) / scale
  const whole = (rounded / displayScale).toLocaleString('en-US')
  if (precision === 0) return (value < 0n ? '−' : '') + whole
  const fraction = (rounded % displayScale).toString().padStart(precision, '0')
  return (value < 0n ? '−' : '') + whole + '.' + fraction
}

export function usd(amount: bigint) {
  return (amount < 0n ? '−$' : '$') + decimal(amount < 0n ? -amount : amount)
}

export function signedUsd(amount: bigint) {
  return (amount > 0n ? '+' : '') + usd(amount)
}

export function inputAmount(amount: bigint) {
  const value = amount.toString().padStart(7, '0')
  return value.slice(0, -6) + '.' + value.slice(-6)
}
