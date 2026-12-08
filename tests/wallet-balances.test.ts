import { afterEach, describe, expect, it, vi } from 'vitest'
import { isPublicKey, parseXStocks, walletBalances } from '../server/wallet-balances.ts'
import { onRequest as pagesWalletBalances } from '../functions/api/wallet-balances.ts'
import { collateralAvailability, summarizeCollateral } from '../src/wallet/collateral.ts'

const address = '11111111111111111111111111111111'
const token2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const spyx = 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W'
const wrongNetwork = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'
const mainnet = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
const endpoint = 'https://rpc.example.test/?api-key=server-test-marker'
const request = (query = 'address=' + address, method = 'GET') =>
  new Request('https://trade-credit.test/api/wallet-balances?' + query, { method })

function account(pubkey: string, amount: string, uiAmountString: string, mint = spyx, state = 'initialized') {
  return {
    pubkey,
    account: {
      owner: token2022,
      data: { program: 'spl-token-2022', parsed: {
        type: 'account', info: { owner: address, mint, state, tokenAmount: { amount, decimals: 8, uiAmountString } },
      } },
    },
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('read-only Solana portfolio', () => {
  it('counts exact base units and scaled UI amounts, filters by issuer mint and labels frozen holdings', () => {
    const portfolio = parseXStocks(address, { context: { slot: 1200 }, value: [
      account('a', '3386651', '0.03411963'),
      account('b', '9007199254740993', '90071992.54740993', spyx, 'frozen'),
      account('c', '0', '0'),
      account('spoof', '100', '100', 'not-an-issuer-mint'),
    ] })
    expect(portfolio.holdings).toEqual([{
      mint: spyx, symbol: 'SPYx', raw: '9007199258127644', amount: '90071992.58152956', accounts: 2, frozenAccounts: 1,
    }])
    expect(portfolio.slot).toBe(1200)
  })

  it('rejects duplicate or malformed token accounts instead of misreporting a zero balance', () => {
    const valid = account('same', '1', '0.00000001')
    expect(() => parseXStocks(address, { context: { slot: 1 }, value: [valid, valid] })).toThrow()
    expect(() => parseXStocks(address, { context: { slot: 1 }, value: [account('bad', '1', 'NaN')] })).toThrow()
  })

  it('validates decoded key length and rejects arbitrary methods and duplicate inputs without RPC calls', async () => {
    const rpc = vi.fn()
    vi.stubGlobal('fetch', rpc)
    expect(isPublicKey(address)).toBe(true)
    expect(isPublicKey(spyx)).toBe(true)
    expect(isPublicKey('1'.repeat(33))).toBe(false)
    expect((await walletBalances(request(undefined, 'POST'), endpoint)).status).toBe(405)
    expect((await walletBalances(request('address=invalid'), endpoint)).status).toBe(400)
    expect((await walletBalances(request('address=' + address + '&method=getSlot'), endpoint)).status).toBe(400)
    expect((await walletBalances(request('address=' + address + '&address=' + spyx), endpoint)).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('uses only fixed read methods and never returns the server RPC URL', async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce(Response.json({ result: mainnet }))
      .mockResolvedValueOnce(Response.json({ result: { context: { slot: 123 }, value: [] } }))
    vi.stubGlobal('fetch', rpc)
    const response = await walletBalances(request(), endpoint)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const body = await response.text()
    expect(JSON.parse(body)).toMatchObject({ address, slot: 123, holdings: [] })
    expect(body).not.toContain('server-test-marker')
    const payloads = rpc.mock.calls.map(([, options]) => JSON.parse(options.body))
    expect(payloads).toEqual([
      { jsonrpc: '2.0', id: 1, method: 'getGenesisHash', params: [] },
      { jsonrpc: '2.0', id: 1, method: 'getTokenAccountsByOwner',
        params: [address, { programId: token2022 }, { encoding: 'jsonParsed', commitment: 'finalized' }] },
    ])
  })

  it('refuses another network and returns a clean failure on a provider error', async () => {
    const rpc = vi.fn().mockResolvedValueOnce(Response.json({ result: wrongNetwork }))
      .mockRejectedValueOnce(new Error(endpoint))
    vi.stubGlobal('fetch', rpc)
    expect((await walletBalances(request(), endpoint)).status).toBe(502)
    expect(rpc).toHaveBeenCalledTimes(1)
    const failure = await walletBalances(request(), endpoint)
    expect(failure.status).toBe(502)
    expect(await failure.text()).not.toContain('server-test-marker')
  })

  it('requires a Pages secret and keeps invalid requests away from RPC', async () => {
    const rpc = vi.fn()
    vi.stubGlobal('fetch', rpc)
    expect((await pagesWalletBalances({ request: request(), env: {} })).status).toBe(503)
    expect((await pagesWalletBalances({ request: request(undefined, 'POST'), env: {} })).status).toBe(405)
    expect((await pagesWalletBalances({ request: request('address=invalid'), env: { HELIUS_API_KEY: 'test-binding' } })).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('uses the Pages binding only for the fixed Helius host and read operations', async () => {
    const binding = 'test-binding'
    const rpc = vi.fn()
      .mockResolvedValueOnce(Response.json({ result: mainnet }))
      .mockResolvedValueOnce(Response.json({ result: { context: { slot: 123 }, value: [] } }))
    vi.stubGlobal('fetch', rpc)
    const response = await pagesWalletBalances({ request: request(), env: { HELIUS_API_KEY: binding } })
    expect(response.status).toBe(200)
    expect(await response.text()).not.toContain(binding)
    const calls = rpc.mock.calls.map(([url, options]) => ({
      host: url.hostname, key: url.searchParams.get('api-key'), method: JSON.parse(options.body).method,
    }))
    expect(calls).toEqual([
      { host: 'mainnet.helius-rpc.com', key: binding, method: 'getGenesisHash' },
      { host: 'mainnet.helius-rpc.com', key: binding, method: 'getTokenAccountsByOwner' },
    ])
  })

  it('does not forward the Helius request across redirects', async () => {
    const rpc = vi.fn().mockResolvedValue(new Response(null, {
      status: 302, headers: { location: 'https://other.example/' },
    }))
    vi.stubGlobal('fetch', rpc)
    const response = await pagesWalletBalances({ request: request(), env: { HELIUS_API_KEY: 'test-binding' } })
    expect(response.status).toBe(502)
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc.mock.calls[0][1].redirect).toBe('manual')
  })
})

describe('xStocks collateral availability', () => {
  it('classifies verified SPYx reserve, unwired xStocks like AMZNx, and frozen accounts honestly', () => {
    const holdings = [
      { mint: spyx, symbol: 'SPYx', raw: '100000000', amount: '1', accounts: 1, frozenAccounts: 0 },
      { mint: 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg', symbol: 'AMZNx', raw: '125000000', amount: '1.25', accounts: 1, frozenAccounts: 0 },
      { mint: spyx, symbol: 'SPYx', raw: '50000000', amount: '0.5', accounts: 1, frozenAccounts: 1 },
      { mint: spyx, symbol: 'SPYx', raw: '50000000', amount: '0.5', accounts: 2, frozenAccounts: 1 },
    ]
    expect(collateralAvailability(holdings[0]).tone).toBe('verified')
    expect(collateralAvailability(holdings[1]).tone).toBe('neutral')
    expect(collateralAvailability(holdings[2]).badge).toContain('Frozen')
    expect(collateralAvailability(holdings[3]).badge).toContain('Partially frozen')
    expect(summarizeCollateral(holdings)).toEqual({ total: 4, verifiedReserve: 1, unwired: 1, frozen: 2 })
  })
})
