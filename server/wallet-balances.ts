import registry from './xstocks.json' with { type: 'json' }
import type { Holding, Portfolio } from '../src/wallet/types.ts'

const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const token2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const mainnetGenesisHash = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
const publicRpc = 'https://api.mainnet.solana.com'
const issuerMints = new Map(Object.entries(registry.mints))

export function isPublicKey(value: string) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false
  let number = 0n
  for (const digit of value) number = number * 58n + BigInt(alphabet.indexOf(digit))
  const zeroes = value.match(/^1*/)?.[0].length ?? 0
  const bytes = number === 0n ? 0 : Math.ceil(number.toString(16).length / 2)
  return zeroes + bytes === 32
}

type TokenResult = {
  context?: { slot?: number }
  value?: {
    pubkey: string
    account?: {
      owner?: string
      data?: {
        program?: string
        parsed?: {
          type?: string
          info?: {
            owner?: string; mint?: string; state?: string
            tokenAmount?: { amount?: string; decimals?: number; uiAmountString?: string }
          }
        }
      }
    }
  }[]
}

function exactDisplay(amount: bigint, decimals: number) {
  if (!decimals) return amount.toString()
  const digits = amount.toString().padStart(decimals + 1, '0')
  const fraction = digits.slice(-decimals).replace(/0+$/, '')
  return fraction ? digits.slice(0, -decimals) + '.' + fraction : digits.slice(0, -decimals)
}

export function parseXStocks(address: string, result: TokenResult): Portfolio {
  const slot = result?.context?.slot
  if (!Array.isArray(result?.value) || typeof slot !== 'number' || !Number.isSafeInteger(slot) || slot <= 0) {
    throw new Error('Invalid RPC account response.')
  }
  const totals = new Map<string, { holding: Holding; units: bigint; scaled: bigint; decimals: number }>()
  const seen = new Set<string>()
  for (const entry of result.value) {
    const data = entry.account?.data
    const info = data?.parsed?.info
    if (entry.account?.owner !== token2022 || data?.program !== 'spl-token-2022' ||
        data.parsed?.type !== 'account' || info?.owner !== address || !info.mint ||
        seen.has(entry.pubkey)) throw new Error('Unexpected or unparsed Token-2022 account.')
    seen.add(entry.pubkey)
    const mint = info.mint
    const symbol = issuerMints.get(mint)
    if (!symbol) continue
    const { amount, decimals, uiAmountString } = info.tokenAmount ?? {}
    if (typeof amount !== 'string' || !/^\d{1,20}$/.test(amount) || typeof decimals !== 'number' ||
        !Number.isInteger(decimals) || decimals < 0 || decimals > 18 ||
        typeof uiAmountString !== 'string' || !/^\d{1,25}(\.\d{1,24})?$/.test(uiAmountString)) {
      throw new Error('Invalid xStock amount returned by RPC.')
    }
    const units = BigInt(amount)
    if (!units) continue
    const [whole, fraction = ''] = uiAmountString.split('.')
    const scaled = BigInt(whole + fraction.slice(0, decimals).padEnd(decimals, '0'))
    let total = totals.get(mint)
    if (!total) {
      total = { holding: { mint, symbol, raw: '', amount: '', accounts: 0, frozenAccounts: 0 }, units: 0n, scaled: 0n, decimals }
      totals.set(mint, total)
    }
    if (total.decimals !== decimals) throw new Error('Inconsistent xStock decimals.')
    total.units += units
    total.scaled += scaled
    total.holding.accounts++
    if (info.state === 'frozen') total.holding.frozenAccounts++
  }
  const holdings = [...totals.values()].map(({ holding, units, scaled, decimals }) => ({
    ...holding, raw: units.toString(), amount: exactDisplay(scaled, decimals),
  })).sort((a, b) => a.symbol.localeCompare(b.symbol))
  return { address, slot, registryDate: registry.observedOn, registrySize: issuerMints.size, holdings }
}

type ReadMethod = 'getGenesisHash' | 'getTokenAccountsByOwner'

async function rpcRead(endpoint: URL, method: ReadMethod, params: unknown[], signal: AbortSignal) {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal, redirect: 'manual',
  })
  if (!response.ok) throw new Error('Solana RPC request failed.')
  const { result, error } = await response.json() as { result?: unknown; error?: unknown }
  if (error || result === undefined) throw new Error('Solana RPC returned an error.')
  return result
}

function json(value: unknown, status = 200, headers?: Record<string, string>) {
  return Response.json(value, { status, headers: {
    'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', ...headers,
  } })
}

export async function walletBalances(request: Request, rpc: string | null = publicRpc) {
  if (request.method !== 'GET') return json({ error: 'Use GET.' }, 405, { allow: 'GET' })
  const query = new URL(request.url).searchParams
  const addresses = query.getAll('address')
  const [address] = addresses
  if (addresses.length !== 1 || !isPublicKey(address) || query.size !== 1) {
    return json({ error: 'Provide one valid Solana public address.' }, 400)
  }
  if (!rpc) return json({ error: 'Wallet read service is unavailable.' }, 503)
  try {
    const endpoint = new URL(rpc)
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) throw new Error('Invalid RPC configuration.')
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8_000)])
    const genesis = await rpcRead(endpoint, 'getGenesisHash', [], signal)
    if (genesis !== mainnetGenesisHash) throw new Error('RPC is not Solana mainnet.')
    const result = await rpcRead(endpoint, 'getTokenAccountsByOwner',
      [address, { programId: token2022 }, { encoding: 'jsonParsed', commitment: 'finalized' }], signal)
    return json(parseXStocks(address, result as TokenResult))
  } catch {
    return json({ error: 'Could not verify balances on Solana mainnet. Try again shortly.' }, 502)
  }
}
