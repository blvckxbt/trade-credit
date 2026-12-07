import { writeFile } from 'node:fs/promises'
import { address, createNoopSigner } from '@solana/kit'
import type { Address } from '@solana/kit'
import { KaminoAction, VanillaObligation } from '@kamino-finance/klend-sdk'
import {
  buildDepositIxsResolved, buildMarketOrderPacketFromMarketParams, decodeTokenAccount, EMBER_PROGRAM_ADDRESS, buildPlaceMarketOrderIxResolved,
  getActiveTraderBufferAddresses, getEmberStateAddress, getEmberVaultAddress, getGlobalTraderIndexAddresses,
  getPhoenixSplineCollectionAddress, getTraderAddresses, PHOENIX_GLOBAL_CONFIGURATION_ADDRESS,
  PHOENIX_LOG_AUTHORITY_ADDRESS, PHOENIX_PROGRAM_ADDRESS, Side, USDC_MINT_ADDRESS,
} from '@ellipsis-labs/rise'
import type { Authority, BuildWithdrawIxsResolvedInput } from '@ellipsis-labs/rise'
import { AddressLookupTableAccount, Keypair, PublicKey } from '@solana/web3.js'
import type { TransactionInstruction } from '@solana/web3.js'
import { fromKit, inspectV0 } from './local.mts'
import { readKamino, readPhoenix } from './markets.mts'
import { addresses, owned, pretty, readAccounts, rpcHost, safeError } from './rpc.mts'

async function buildProbe() {
  const payer = Keypair.generate().publicKey
  const owner = createNoopSigner(address(payer.toBase58()))
  const authority = owner.address as Authority
  const [lending, phoenix] = await Promise.all([readKamino(), readPhoenix()])
  const { configuration, params } = phoenix
  if (USDC_MINT_ADDRESS !== addresses.usdc || configuration.quoteDecimals !== 6) throw new Error('USDC or quote scale mismatch.')
  const fetcher = {
    addresses: { globalConfigurationAddress: PHOENIX_GLOBAL_CONFIGURATION_ADDRESS, phoenixProgramAddress: PHOENIX_PROGRAM_ADDRESS },
    async fetchAccount(key: Address) {
      const current = await readAccounts([key], phoenix.evidence.configurationSlot)
      return { data: owned(current.accounts[0], PHOENIX_PROGRAM_ADDRESS) }
    },
  }
  const [globalTraderIndex, activeTraderBuffer, emberState, emberVault, splineCollection, usdc, margin] = await Promise.all([
    getGlobalTraderIndexAddresses(fetcher, configuration), getActiveTraderBufferAddresses(fetcher, configuration),
    getEmberStateAddress(), getEmberVaultAddress(), getPhoenixSplineCollectionAddress(params.marketAccount),
    getTraderAddresses(authority, USDC_MINT_ADDRESS, 0, 0),
    getTraderAddresses(authority, configuration.canonicalTokenMintKey, 0, 0),
  ])
  const { accounts: custody } = await readAccounts([emberState, emberVault, configuration.globalVaultKey])
  const [ember, inputVault, marginVault] = custody
  if (ember?.owner !== EMBER_PROGRAM_ADDRESS || !inputVault || !marginVault || inputVault.owner !== addresses.token || marginVault.owner !== addresses.token) {
    throw new Error('Missing Ember and Phoenix vault accounts.')
  }
  if (decodeTokenAccount(inputVault.data).mint !== addresses.usdc ||
      decodeTokenAccount(marginVault.data).mint !== configuration.canonicalTokenMintKey) {
    throw new Error('Public input and margin vault mint relationship did not match.')
  }
  const exchange: BuildWithdrawIxsResolvedInput['exchange'] = {
    globalConfigurationAddress: PHOENIX_GLOBAL_CONFIGURATION_ADDRESS, phoenixProgramAddress: PHOENIX_PROGRAM_ADDRESS,
    logAuthorityAddress: PHOENIX_LOG_AUTHORITY_ADDRESS, canonicalMint: configuration.canonicalTokenMintKey,
    usdcMint: USDC_MINT_ADDRESS, perpAssetMap: configuration.perpAssetMapKey, globalVault: configuration.globalVaultKey,
    withdrawQueue: configuration.withdrawQueueKey, activeTraderBuffer, globalTraderIndex, emberState, emberVault,
  }
  const trader = { authority, traderAccount: usdc.traderAccount, usdcTokenAccount: usdc.traderTokenAccount,
    phoenixTokenAccount: margin.traderTokenAccount }
  const market = { marketAddress: params.marketAccount, splineCollection }
  const orderPacket = buildMarketOrderPacketFromMarketParams({
    side: Side.Bid, baseUnits: '0.01', minBaseUnitsToFill: '0.01', priceLimitUsd: '100',
  }, { tickSize: params.tickSize, baseLotsDecimals: params.baseLotDecimals })
  const marginInstructions = buildDepositIxsResolved({ exchange, trader, amount: 10_000_000n }).instructions.map(fromKit)
  const open = fromKit(buildPlaceMarketOrderIxResolved({ exchange, market, trader, orderPacket }))
  const common = { kaminoMarket: lending.market, currentLedgerInstant: lending.instant, owner,
    obligation: new VanillaObligation(addresses.klend), useV2Ixs: true, scopeRefreshConfig: undefined,
    includeAtaIxs: false, initUserMetadata: { skipInitialization: false, skipLutCreation: true } }
  const combined = await KaminoAction.buildDepositAndBorrowTxns({ ...common, depositAmount: '100000000',
    borrowAmount: '10000000', depositReserveAddress: addresses.collateralReserve, borrowReserveAddress: addresses.debtReserve })
  const klend = KaminoAction.actionToIxs(combined).map(fromKit)
  const preStaged = await KaminoAction.buildBorrowTxns({ ...common,
    initUserMetadata: { skipInitialization: true, skipLutCreation: true },
    reserveAddress: addresses.debtReserve, amount: '10000000',
    obligationCustomizations: { addedDepositReserves: [addresses.collateralReserve] } })
  const borrow = KaminoAction.actionToIxs(preStaged).map(fromKit)
  const inspect = (instructions: TransactionInstruction[]) => {
    const { message, ...details } = inspectV0(instructions, payer)
    return { ...details, instructionCount: message.compiledInstructions.length,
      instructions: instructions.map(ix => ({ program: ix.programId.toBase58(), dataHex: ix.data.toString('hex'),
        accounts: ix.keys.map(meta => ({ address: meta.pubkey.toBase58(), signer: meta.isSigner, writable: meta.isWritable })) })) }
  }
  const full = [...klend, ...marginInstructions, open]
  const staged = [...borrow, ...marginInstructions, open]
  function hypotheticalAlt(instructions: TransactionInstruction[]) {
    const eligible = [...new Set(instructions.flatMap(ix => ix.keys.filter(meta => !meta.isSigner)
      .map(meta => meta.pubkey.toBase58())))].map(key => new PublicKey(key))
    const hypothetical = new AddressLookupTableAccount({ key: Keypair.generate().publicKey,
      state: { deactivationSlot: 2n ** 64n - 1n, lastExtendedSlot: 0, lastExtendedSlotStartIndex: 0, addresses: eligible } })
    const { message, ...sizing } = inspectV0(instructions, payer, PublicKey.default.toBase58(), [hypothetical])
    return { ...sizing, lookupAccounts: message.addressTableLookups.reduce((count, lookup) =>
      count + lookup.readonlyIndexes.length + lookup.writableIndexes.length, 0) }
  }
  return {
    snapshot: { kamino: lending.evidence.reserveSnapshotSlot, phoenix: phoenix.evidence.orderbookSlot },
    candidate: inspect(full),
    preparedCollateralCandidate: inspect(staged),
    hypotheticalAltSizing: { full: hypotheticalAlt(full), staged: hypotheticalAlt(staged),
      note: 'Hypothetical in-memory ALT, not an activated lookup table or an execution proof.' },
    qualification: 'V0 byte sizing without ALTs. Public program accounts, unsigned message with an unfunded ephemeral placeholder trader. No onboarding or live execution. Generic 100 USDC limit is sizing input, not a quote.',
  }
}

const output = process.argv[2] ?? '../../artifacts/evidence/solana/atomic-probe.json'
try {
  const report = await buildProbe()
  await writeFile(output, pretty({ mode: 'unsigned instruction sizing only', rpcHost, ...report }) + '\n')
  console.log('Combined', report.candidate.bytes, 'bytes; staged collateral', report.preparedCollateralCandidate.bytes, 'bytes')
} catch (error) {
  const message = safeError(error)
  await writeFile(output, pretty({ mode: 'unsigned instruction sizing only', rpcHost, error: message }) + '\n')
  console.error(message)
  process.exitCode = 1
}
