import { address, createDefaultRpcTransport, createSolanaRpcFromTransport } from '@solana/kit'
import type { Address, RpcTransport } from '@solana/kit'

export const addresses = {
  klend: address('KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD'),
  market: address('5wJeMrUYECGq41fxRESKALVcHnNX26TAWy4W98yULsua'),
  collateralReserve: address('UvXjBuC7YZYaGB9Rn1PpBD1GySmjzunXgE8Zev9ua8d'),
  debtReserve: address('97zoywd8mPZsGTg8q1wdD2Wgkdrs2tqusp1Qqcxbyj7E'),
  spyx: address('XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W'),
  usdc: address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'),
  token: address('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),
  token2022: address('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'),
  upgradeableLoader: address('BPFLoaderUpgradeab1e11111111111111111111111'),
}

const reads = new Set([
  'getAccountInfo', 'getMultipleAccounts', 'getProgramAccounts', 'getSlot', 'getBlockTime', 'getSlotLeaders', 'getGenesisHash',
])
const endpoint = new URL(process.env.TRADE_CREDIT_READ_RPC ?? 'https://api.mainnet.solana.com')
if (endpoint.protocol !== 'https:') throw new Error('Public snapshot RPC requires HTTPS.')
const http = createDefaultRpcTransport({ url: endpoint.href })
export const readOnly: RpcTransport = async request => {
  const method = (request.payload as { method?: string }).method
  if (!method || !reads.has(method)) throw new Error('Solana lab RPC only permits public account reads.')
  const timeout = AbortSignal.timeout(25_000)
  try {
    return await http({ ...request, signal: request.signal ? AbortSignal.any([request.signal, timeout]) : timeout })
  } catch (error) {
    throw new Error(safeError(error))
  }
}
export const rpc = createSolanaRpcFromTransport(readOnly)
export const rpcHost = endpoint.hostname
export function safeError(error: unknown) {
  let message = error instanceof Error ? error.message : String(error)
  for (const value of [...endpoint.searchParams.values(), endpoint.username, endpoint.password]) {
    if (value) message = message.replaceAll(value, '[redacted]')
  }
  return message
}
export const commitment = 'finalized' as const

export async function readAccounts(keys: Address[], minContextSlot?: bigint) {
  const { context, value } = await rpc.getMultipleAccounts(keys, {
    encoding: 'base64', commitment, ...(minContextSlot === undefined ? {} : { minContextSlot }),
  }).send()
  const accounts = value.map((account, index) => account && {
    address: keys[index],
    owner: account.owner,
    executable: account.executable,
    lamports: account.lamports,
    data: Buffer.from(account.data[0], 'base64'),
  })
  return { slot: context.slot, accounts }
}

export function owned(account: Awaited<ReturnType<typeof readAccounts>>['accounts'][number], owner: Address) {
  if (!account || account.owner !== owner || account.executable) throw new Error('Unexpected public account owner or missing data.')
  return account.data
}

export function pretty(value: unknown) {
  return JSON.stringify(value, (_key, item) => typeof item === 'bigint' ? item.toString() : item, 2)
}
