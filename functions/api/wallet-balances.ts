import { walletBalances } from '../../server/wallet-balances.ts'

type WalletContext = {
  request: Request
  env: { HELIUS_API_KEY?: string }
}

export function onRequest({ request, env }: WalletContext) {
  const key = env.HELIUS_API_KEY?.trim()
  if (!key) return walletBalances(request, null)

  const rpc = new URL('https://mainnet.helius-rpc.com/')
  rpc.searchParams.set('api-key', key)
  return walletBalances(request, rpc.href)
}
