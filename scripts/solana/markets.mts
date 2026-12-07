import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { KaminoMarket, Reserve, getCurrentLedgerInstant } from '@kamino-finance/klend-sdk'
import {
  decodeGlobalConfiguration, decodeMint, decodeOrderbookHeader, decodePerpAssetMap, PHOENIX_GLOBAL_CONFIGURATION_ADDRESS,
  PHOENIX_PROGRAM_ADDRESS, USDC_MINT_ADDRESS,
} from '@ellipsis-labs/rise'
import { addresses, commitment, owned, pretty, readAccounts, rpc, rpcHost, safeError } from './rpc.mts'

export async function readKamino() {
  const [original, market] = await Promise.all([
    readAccounts([addresses.collateralReserve, addresses.debtReserve, addresses.spyx, addresses.usdc]),
    KaminoMarket.load(rpc, addresses.market, 300, addresses.klend),
  ])
  const [collateralAccount, debtAccount, spyxAccount, usdcAccount] = original.accounts
  const pledged = Reserve.decode(owned(collateralAccount, addresses.klend))
  const loan = Reserve.decode(owned(debtAccount, addresses.klend))
  const spyx = decodeMint(owned(spyxAccount, addresses.token2022))
  const usdc = decodeMint(owned(usdcAccount, addresses.token))
  if (!market || pledged.lendingMarket !== addresses.market || loan.lendingMarket !== addresses.market ||
      pledged.liquidity.mintPubkey !== addresses.spyx || loan.liquidity.mintPubkey !== addresses.usdc ||
      spyx.decimals !== 8 || usdc.decimals !== 6) throw new Error('Kamino pair or mint ownership did not match.')
  const collateral = market.getReserveByAddress(addresses.collateralReserve)
  const debt = market.getReserveByAddress(addresses.debtReserve)
  if (!collateral || !debt) throw new Error('The active Kamino market is missing one reserve.')
  const instant = await getCurrentLedgerInstant(rpc, commitment)
  return {
    market, collateral, debt, instant,
    evidence: {
      reserveSnapshotSlot: original.slot, interestEvaluation: instant, program: addresses.klend,
      market: addresses.market, name: market.getName(), collateralReserve: addresses.collateralReserve,
      debtReserve: addresses.debtReserve, spyx: { mint: addresses.spyx, decimals: spyx.decimals, owner: addresses.token2022 },
      usdc: { mint: addresses.usdc, decimals: usdc.decimals, owner: addresses.token },
      maxLtvPct: pledged.config.loanToValuePct, liquidationLtvPct: pledged.config.liquidationThresholdPct,
      collateralStatus: pledged.config.status, debtStatus: loan.config.status,
      reserveRawUsdcAvailable: loan.liquidity.totalAvailableAmount.toString(),
      usdcBorrowLimitBaseUnits: loan.config.borrowLimit.toString(),
      usdcBorrowFactorPct: loan.config.borrowFactorPct.toString(),
      borrowAprPct: debt.calculateBorrowAPR(instant, market.state.referralFeeBps) * 100,
      collateralOraclePrice: collateral.hasValidOraclePrice() ? collateral.getOracleMarketPrice().toString() : null,
      elevationGroups: pledged.config.elevationGroups.filter(value => value > 0),
    },
  }
}

export async function readPhoenix() {
  const first = await readAccounts([PHOENIX_GLOBAL_CONFIGURATION_ADDRESS])
  const configuration = decodeGlobalConfiguration(owned(first.accounts[0], PHOENIX_PROGRAM_ADDRESS))
  const data = await readAccounts([configuration.perpAssetMapKey, configuration.canonicalTokenMintKey, USDC_MINT_ADDRESS], first.slot)
  const map = decodePerpAssetMap(owned(data.accounts[0], PHOENIX_PROGRAM_ADDRESS))
  const sol = map.metadata.entries.find(asset => asset.key === 'SOL')
  if (!sol) throw new Error('SOL perp missing from Phoenix asset map.')
  const params = sol.value.staticMarketParams
  const book = await readAccounts([params.marketAccount], data.slot)
  const header = decodeOrderbookHeader(owned(book.accounts[0], PHOENIX_PROGRAM_ADDRESS))
  return {
    configuration, params,
    evidence: {
      configurationSlot: first.slot, assetMapSlot: data.slot, orderbookSlot: book.slot,
      program: PHOENIX_PROGRAM_ADDRESS, assetMap: configuration.perpAssetMapKey, market: params.marketAccount,
      assets: map.metadata.entries.map(asset => asset.key), onchainSymbol: sol.key,
      usdcInputMint: USDC_MINT_ADDRESS, usdcDecimals: decodeMint(owned(data.accounts[2], addresses.token)).decimals,
      canonicalMarginMint: configuration.canonicalTokenMintKey,
      canonicalMarginDecimals: decodeMint(owned(data.accounts[1], addresses.token)).decimals,
      exchangeStatus: configuration.exchangeStatus, marketMetadata: params, risk: sol.value.riskParams,
      fundingAccumulator: sol.value.fundingAccumulator, oraclePriceSequence: sol.value.oraclePrice.priceSequenceNumber,
      orderbook: header,
    },
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [kamino, phoenix] = await Promise.allSettled([readKamino(), readPhoenix()])
  const collect = (result: typeof kamino | typeof phoenix) => result.status === 'fulfilled'
    ? result.value.evidence : { error: safeError(result.reason) }
  const output = { mode: 'mainnet read only', rpcHost, observedAt: new Date().toISOString(),
    kamino: collect(kamino), phoenix: collect(phoenix) }
  const json = pretty(output)
  if (process.argv[2]) await writeFile(process.argv[2], json + '\n')
  console.log(json)
  if (kamino.status !== 'fulfilled' || phoenix.status !== 'fulfilled') process.exitCode = 1
}
