export type Holding = {
  mint: string
  symbol: string
  raw: string
  amount: string
  accounts: number
  frozenAccounts: number
}

export type Portfolio = {
  address: string
  slot: number
  registryDate: string
  registrySize: number
  holdings: Holding[]
}
