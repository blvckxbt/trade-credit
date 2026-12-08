import { createHash, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { address, createNoopSigner, lamports } from '@solana/kit'
import type { Address } from '@solana/kit'
import { KaminoAction, KaminoMarket, KaminoObligation, Obligation, U64_MAX, VanillaObligation, getAssociatedTokenAddress } from '@kamino-finance/klend-sdk'
import {
  buildCancelAllIxResolved, buildDepositIxsResolved, buildLimitOrderPacketFromMarketParams,
  buildMarketOrderPacketFromMarketParams, buildPlaceLimitOrderIxResolved, buildPlaceMarketOrderIxResolved, buildWithdrawIxsResolved,
  decodeGlobalConfiguration, decodeTrader, EMBER_PROGRAM_ADDRESS, getAssociatedTokenAccountAddress, OrderFlags, PHOENIX_PROGRAM_ADDRESS, Side,
} from '@ellipsis-labs/rise'
import type { BuildDepositIxsResolvedInput, BuildPlaceMarketOrderIxResolvedInput, BuildWithdrawIxsResolvedInput } from '@ellipsis-labs/rise'
import { ComputeBudgetProgram, Keypair, PublicKey, TransactionInstruction } from '@solana/web3.js'
import { LiteSVM } from 'litesvm'
import { addLocalTokenBalance, addPrograms, createLocalLookupTable, forkRpc, fromKit, inspectV0, localTokenBalance, mirrorInstructionAccounts, state, transact } from './local.mts'
import { readKamino } from './markets.mts'
import { nextSolanaAction } from '../../src/sdk/solana-sequence.ts'
import { addresses, pretty, readAccounts, rpcHost, safeError } from './rpc.mts'
import type { SandboxBalances, SandboxScenario, SandboxStage, SandboxState, SandboxStepRecord } from '../../src/lab/sandbox-types.ts'

type FixtureIx = { name: string; programId: string; accounts: { pubkey: string; isSigner: boolean; isWritable: boolean }[]; dataBase64: string }
type RiseFixture = {
  schemaVersion: number; keypairBaseSeed: string; addresses: Record<string, string | string[]>
  mints: { name: string; pubkey: string }[]
  signers: { name: string; seed: string; pubkey: string; initialLamports?: number }[]
  actors: { name: string; signer: string; pubkey: string; traderAccount: string; fakeUsdcTokenAccount: string; phoenixTokenAccount: string }[]
  markets: { symbol: string; orderbook: string; spline: string; baseLotDecimals: number; tickSizeInQuoteLotsPerBaseLot: number }[]
  setupTransactions: { name: string; signerSeeds: string[]; instructions: FixtureIx[] }[]
}

const DEPOSIT_SPYX = 100_000_000n
const BORROW_USDC = 10_000_000n
const NON_INITIAL_META = { skipInitialization: true, skipLutCreation: true } as const

function fmt(raw: bigint, decimals: number, fixed = decimals) {
  const neg = raw < 0n
  const abs = neg ? -raw : raw
  const padded = abs.toString().padStart(decimals + 1, '0')
  const whole = padded.slice(0, -decimals)
  const frac = padded.slice(-decimals).slice(0, fixed)
  return (neg ? '-' : '') + whole + (fixed > 0 ? '.' + frac : '')
}

function fixtureIx(ix: FixtureIx, replace: Map<string, Address>) {
  return new TransactionInstruction({
    programId: new PublicKey(ix.programId),
    data: Buffer.from(ix.dataBase64, 'base64'),
    keys: ix.accounts.map(meta => ({
      pubkey: new PublicKey(replace.get(meta.pubkey) ?? meta.pubkey),
      isWritable: meta.isWritable,
      isSigner: meta.isSigner,
    })),
  })
}

let cachedKamino: Awaited<ReturnType<typeof readKamino>> | undefined
let cachedMints: Awaited<ReturnType<typeof readAccounts>>['accounts'] | undefined
let cachedRiseFixture: RiseFixture | undefined

async function loadStaticFixtures() {
  if (!cachedRiseFixture) {
    cachedRiseFixture = JSON.parse(
      await readFile(new URL(import.meta.resolve('@ellipsis-labs/rise/test-fixtures/default-localnet.json')), 'utf8'),
    ) as RiseFixture
    if (cachedRiseFixture.schemaVersion !== 1 || cachedRiseFixture.keypairBaseSeed !== 'rise-sdk-localnet-v1') {
      throw new Error('Unrecognized public Rise fixture.')
    }
  }
  if (!cachedKamino) {
    cachedKamino = await readKamino()
    const { evidence } = cachedKamino
    if (!evidence.collateralOraclePrice || evidence.collateralStatus !== 0 || evidence.debtStatus !== 0) {
      throw new Error('Kamino pair lacks active reserves or verified oracle price.')
    }
  }
  if (!cachedMints) {
    const res = await readAccounts([addresses.spyx, addresses.usdc], cachedKamino.instant.slot)
    cachedMints = res.accounts
  }
  return { fixture: cachedRiseFixture, snapshot: cachedKamino, mints: cachedMints }
}

type Session = {
  sessionId: string
  scenario: SandboxScenario
  stage: SandboxStage
  simulation: LiteSVM
  signer: Keypair
  makerSigner: Keypair
  initialSolLamports: bigint
  tradeProceedsRaw: bigint | null
  owner: ReturnType<typeof createNoopSigner>
  snapshot: Awaited<ReturnType<typeof readKamino>>
  forkMarket: KaminoMarket
  obligationAddress: Address
  spyxAta: Address
  usdcAta: Address
  traderAddress: Address
  globalConfigAddress: Address
  phoenixOpening: (amount: bigint) => TransactionInstruction[]
  phoenixClose: TransactionInstruction
  phoenixWithdraw: (amount: bigint) => TransactionInstruction[]
  shiftMarketUp: () => TransactionInstruction[]
  combinedIxs: TransactionInstruction[]
  steps: SandboxStepRecord[]
}

let active: Session | null = null

function readObligation(s: Session) {
  const account = s.simulation.getAccount(s.obligationAddress)
  if (!account.exists || account.programAddress !== addresses.klend) return null
  return KaminoObligation.fromAccountData(
    new Map([[addresses.market, s.forkMarket]]), s.obligationAddress, account.data, s.snapshot.instant,
  )
}

function readPhoenix(s: Session) {
  const account = s.simulation.getAccount(s.traderAddress)
  if (!account.exists || account.programAddress !== PHOENIX_PROGRAM_ADDRESS) throw new Error('Missing local Phoenix trader.')
  return decodeTrader(Buffer.from(account.data))
}

function cooldownSlot(s: Session) {
  const cfg = s.simulation.getAccount(s.globalConfigAddress)
  if (!cfg.exists) return null
  const decoded = decodeGlobalConfiguration(cfg.data)
  const trader = readPhoenix(s)
  if (trader.lastDepositSlot === 0n) return null
  return trader.lastDepositSlot + decoded.depositCooldownPeriodInSlots + 1n
}

function readBalances(s: Session): SandboxBalances {
  const spyxRaw = localTokenBalance(s.simulation, s.spyxAta)
  const usdcRaw = localTokenBalance(s.simulation, s.usdcAta)
  const solLamports = s.simulation.getBalance(s.owner.address) ?? 0n
  const oblAccount = s.simulation.getAccount(s.obligationAddress)
  const rawObl = oblAccount.exists ? Obligation.decode(Buffer.from(oblAccount.data)) : null
  const hasDeposit = Boolean(rawObl?.deposits.some(d => !d.depositedAmount.isZero()))
  const obl = readObligation(s)
  const debtRaw = BigInt(obl?.getBorrows().at(0)?.amount.ceil().toFixed(0) ?? '0')
  const pledgedRaw = hasDeposit ? DEPOSIT_SPYX : 0n
  const trader = readPhoenix(s)
  const marginRaw = trader.state.quoteLotCollateral
  const posLots = trader.positions.entries.reduce((sum, entry) => sum + entry.value.baseLotPosition, 0n)
  const slot = s.simulation.getClock().slot
  const until = cooldownSlot(s)
  const oracleNum = Number(s.snapshot.evidence.collateralOraclePrice)
  const kaminoOraclePriceUsd = Number.isFinite(oracleNum) && oracleNum > 0 ? oracleNum.toFixed(2) : null
  const kaminoLiquidationLtvPct = typeof s.snapshot.evidence.liquidationLtvPct === 'number' ? s.snapshot.evidence.liquidationLtvPct : null
  let kaminoLtvPct: string | null = null
  if (pledgedRaw > 0n && kaminoOraclePriceUsd) {
    const collateralUsd = (Number(pledgedRaw) / 1e8) * oracleNum
    const debtUsd = Number(debtRaw) / 1e6
    if (collateralUsd > 0) kaminoLtvPct = ((debtUsd / collateralUsd) * 100).toFixed(2)
  }
  const residualTopUpDisplay = debtRaw > usdcRaw ? fmt(debtRaw - usdcRaw + 1n, 6) : null
  const tradeProceedsDisplay = s.tradeProceedsRaw !== null ? fmt(s.tradeProceedsRaw, 6) : null
  const realizedPnlRaw = s.tradeProceedsRaw !== null ? s.tradeProceedsRaw - BORROW_USDC : null
  const realizedPnlDisplay = realizedPnlRaw !== null ? (realizedPnlRaw >= 0n ? '+' : '') + fmt(realizedPnlRaw, 6) : null
  const netProfitUsdcDisplay = s.stage === 'completed' && s.scenario === 'profit' ? fmt(usdcRaw, 6) : null
  const gasSpentRaw = s.initialSolLamports - solLamports
  const gasSpentSolDisplay = gasSpentRaw > 0n ? fmt(gasSpentRaw, 9, 6) : '0.000000'
  return {
    walletAddress: s.signer.publicKey.toBase58(),
    obligationAddress: s.obligationAddress,
    phoenixTraderAddress: s.traderAddress,
    spyxRaw: spyxRaw.toString(), spyxDisplay: fmt(spyxRaw, 8),
    pledgedSpyxRaw: pledgedRaw.toString(), pledgedSpyxDisplay: fmt(pledgedRaw, 8),
    usdcRaw: usdcRaw.toString(), usdcDisplay: fmt(usdcRaw, 6),
    solLamports: solLamports.toString(), solDisplay: fmt(solLamports, 9, 4),
    kaminoDebtRaw: debtRaw.toString(), kaminoDebtDisplay: fmt(debtRaw, 6),
    phoenixMarginRaw: marginRaw.toString(), phoenixMarginDisplay: fmt(marginRaw, 6),
    phoenixPositionLots: posLots.toString(), phoenixPositionDisplay: fmt(posLots, 2) + ' SOL',
    slot: slot.toString(),
    cooldownUntilSlot: until ? until.toString() : null,
    cooldownActive: Boolean(until && slot < until),
    kaminoOraclePriceUsd,
    kaminoLiquidationLtvPct,
    kaminoLtvPct,
    residualTopUpDisplay,
    tradeProceedsDisplay,
    realizedPnlDisplay,
    netProfitUsdcDisplay,
    gasSpentSolDisplay,
  }
}

function exportState(s: Session | null): SandboxState {
  if (!s) return { sessionId: '', scenario: 'profit', stage: 'uninitialized', rpcHost, balances: null, steps: [] }
  return { sessionId: s.sessionId, scenario: s.scenario, stage: s.stage, rpcHost, balances: readBalances(s), steps: s.steps }
}

async function initSandbox(scenario: SandboxScenario = 'profit'): Promise<SandboxState> {
  const { fixture, snapshot, mints } = await loadStaticFixtures()
  const simulation = new LiteSVM().withLogBytesLimit(40_000n)
  simulation.warpToSlot(snapshot.instant.slot)
  const clock = simulation.getClock()
  clock.unixTimestamp = snapshot.instant.blockTime
  simulation.setClock(clock)
  await addPrograms(simulation, [PHOENIX_PROGRAM_ADDRESS, EMBER_PROGRAM_ADDRESS, addresses.klend])

  const keys = new Map<string, Keypair>()
  for (const s of fixture.signers) {
    const pair = Keypair.fromSeed(createHash('sha256').update(fixture.keypairBaseSeed + '-' + s.seed).digest())
    if (pair.publicKey.toBase58() !== s.pubkey) throw new Error('Fixture signer mismatch.')
    keys.set(s.pubkey, pair)
    if (s.initialLamports) simulation.airdrop(address(s.pubkey), lamports(BigInt(s.initialLamports)))
  }
  const payer = keys.get(fixture.signers.find(i => i.name === 'payer')!.pubkey)!
  const actor = fixture.actors.find(i => i.name === 'taker0')!
  const signer = keys.get(actor.pubkey)!
  const market = fixture.markets.find(i => i.symbol === 'SOL')!
  const cfg = fixture.addresses
  const make = <T extends Address>(name: string) => address(cfg[name] as string) as T
  type Exchange = BuildWithdrawIxsResolvedInput['exchange']

  const replacement = new Map<string, Address>()
  const fakeMint = fixture.mints.find(m => m.name === 'fakeUsdc')!.pubkey
  replacement.set(fakeMint, addresses.usdc)
  for (const item of fixture.actors) {
    const ata = await getAssociatedTokenAccountAddress(address(item.pubkey), addresses.usdc as Exchange['usdcMint'])
    replacement.set(item.fakeUsdcTokenAccount, ata)
  }
  simulation.setAccount({
    address: addresses.usdc, programAddress: addresses.token, executable: false,
    lamports: lamports(simulation.minimumBalanceForRentExemption(82n)), data: new Uint8Array(82), space: 82n,
  })
  const skipped = new Set(['createFakeUsdcMintAccount', 'mintTaker0FakeUsdc', 'emberDepositTaker0', 'depositTaker0PhoenixCollateral'])
  for (const step of fixture.setupTransactions) {
    const ixs = step.instructions.filter(ix => !skipped.has(ix.name)).map(ix => fixtureIx(ix, replacement))
    const batches = inspectV0(ixs, payer.publicKey).fitsPacket ? [ixs] : ixs.map(ix => [ix])
    for (const batch of batches) {
      const req = new Set([payer.publicKey.toBase58(), ...batch.flatMap(ix => ix.keys.filter(m => m.isSigner).map(m => m.pubkey.toBase58()))])
      const res = transact(simulation, batch, payer, [...req].map(k => keys.get(k)!))
      if (res.result !== 'local execution confirmed') throw new Error('Fixture setup failed at ' + step.name)
    }
  }

  const exchange: Exchange = {
    phoenixProgramAddress: PHOENIX_PROGRAM_ADDRESS, logAuthorityAddress: make('logAuthority'),
    globalConfigurationAddress: make('globalConfig'), perpAssetMap: make('perpAssetMap'),
    globalVault: make('globalVault'), withdrawQueue: make('withdrawQueue'),
    emberState: make('emberState'), emberVault: make('emberVault'),
    canonicalMint: address(fixture.mints.find(m => m.name === 'phoenixCollateral')!.pubkey) as Exchange['canonicalMint'],
    usdcMint: addresses.usdc as Exchange['usdcMint'],
    globalTraderIndex: (cfg.globalTraderIndex as string[]).map(address) as Exchange['globalTraderIndex'],
    activeTraderBuffer: (cfg.activeTraderBuffer as string[]).map(address) as Exchange['activeTraderBuffer'],
  }
  const trader: BuildDepositIxsResolvedInput['trader'] = {
    authority: address(actor.pubkey) as BuildDepositIxsResolvedInput['trader']['authority'],
    traderAccount: address(actor.traderAccount) as BuildDepositIxsResolvedInput['trader']['traderAccount'],
    usdcTokenAccount: replacement.get(actor.fakeUsdcTokenAccount)! as BuildDepositIxsResolvedInput['trader']['usdcTokenAccount'],
    phoenixTokenAccount: address(actor.phoenixTokenAccount) as BuildDepositIxsResolvedInput['trader']['phoenixTokenAccount'],
  }
  const marketCtx: BuildPlaceMarketOrderIxResolvedInput['market'] = {
    marketAddress: address(market.orderbook) as BuildPlaceMarketOrderIxResolvedInput['market']['marketAddress'],
    splineCollection: address(market.spline) as BuildPlaceMarketOrderIxResolvedInput['market']['splineCollection'],
  }
  const order = (side: Side, close: boolean) => fromKit(buildPlaceMarketOrderIxResolved({
    exchange, market: marketCtx, trader,
    orderPacket: buildMarketOrderPacketFromMarketParams({
      side, baseUnits: '0.01', minBaseUnitsToFill: '0.01',
      priceLimitUsd: side === Side.Bid ? '151' : '149',
      orderFlags: close ? OrderFlags.ReduceOnly : OrderFlags.None,
    }, { tickSize: market.tickSizeInQuoteLotsPerBaseLot, baseLotsDecimals: market.baseLotDecimals }),
  }))

  const owner = createNoopSigner(address(signer.publicKey.toBase58()))
  simulation.airdrop(owner.address, lamports(100_000_000_000n))
  for (const token of mints) {
    if (!token || token.executable) throw new Error('Missing local mint fixture.')
    if (simulation.getAccount(token.address).exists) continue
    simulation.setAccount({ address: token.address, programAddress: token.owner, executable: false, lamports: token.lamports, data: token.data, space: BigInt(token.data.length) })
  }
  const [spyxAta, usdcAta] = await Promise.all([
    getAssociatedTokenAddress(addresses.spyx, owner.address, addresses.token2022),
    getAssociatedTokenAddress(addresses.usdc, owner.address, addresses.token),
  ])
  addLocalTokenBalance(simulation, spyxAta, addresses.spyx, addresses.token2022, owner.address, DEPOSIT_SPYX)
  const forkMarket = await KaminoMarket.loadWithReserves(forkRpc(simulation), snapshot.market.state, snapshot.market.reserves, addresses.market, 300, addresses.klend)
  const combined = await KaminoAction.buildDepositAndBorrowTxns({
    kaminoMarket: snapshot.market, owner, obligation: new VanillaObligation(addresses.klend), useV2Ixs: true,
    currentLedgerInstant: snapshot.instant, scopeRefreshConfig: undefined, includeAtaIxs: false,
    initUserMetadata: { skipInitialization: false, skipLutCreation: true },
    depositReserveAddress: addresses.collateralReserve, borrowReserveAddress: addresses.debtReserve,
    depositAmount: DEPOSIT_SPYX.toString(), borrowAmount: BORROW_USDC.toString(),
  })
  const obligationAddress = await combined.getObligationPda()
  const combinedIxs = KaminoAction.actionToIxs(combined).map(fromKit)
  await mirrorInstructionAccounts(simulation, combinedIxs, snapshot.instant.slot)
  const deposit = (amount: bigint) => buildDepositIxsResolved({ exchange, trader, amount }).instructions.map(fromKit)
  const openIx = order(Side.Bid, false)
  const closeIx = order(Side.Ask, true)
  const withdraw = (amount: bigint) => buildWithdrawIxsResolved({ exchange, trader, amount }).instructions.map(fromKit)
  const makerActor = fixture.actors.find(i => i.name === 'orderbookTrader')!
  const makerSigner = keys.get(makerActor.pubkey)!
  const makerTrader: BuildDepositIxsResolvedInput['trader'] = {
    authority: address(makerActor.pubkey) as BuildDepositIxsResolvedInput['trader']['authority'],
    traderAccount: address(makerActor.traderAccount) as BuildDepositIxsResolvedInput['trader']['traderAccount'],
    usdcTokenAccount: replacement.get(makerActor.fakeUsdcTokenAccount)! as BuildDepositIxsResolvedInput['trader']['usdcTokenAccount'],
    phoenixTokenAccount: address(makerActor.phoenixTokenAccount) as BuildDepositIxsResolvedInput['trader']['phoenixTokenAccount'],
  }
  const shiftMarketUp = () => [
    fromKit(buildCancelAllIxResolved({ exchange, market: marketCtx, trader: makerTrader })),
    fromKit(buildPlaceLimitOrderIxResolved({
      exchange, market: marketCtx, trader: makerTrader,
      orderPacket: buildLimitOrderPacketFromMarketParams({
        side: Side.Bid, baseUnits: '0.05', priceUsd: '165',
      }, { tickSize: market.tickSizeInQuoteLotsPerBaseLot, baseLotsDecimals: market.baseLotDecimals }),
    })),
  ]

  active = {
    sessionId: randomUUID(), scenario, stage: 'ready', simulation, signer, makerSigner,
    initialSolLamports: simulation.getBalance(owner.address) ?? 0n, tradeProceedsRaw: null,
    owner, snapshot, forkMarket, obligationAddress, spyxAta, usdcAta, traderAddress: trader.traderAccount,
    globalConfigAddress: exchange.globalConfigurationAddress,
    phoenixOpening: amount => [...deposit(amount), openIx], phoenixClose: closeIx, phoenixWithdraw: withdraw, shiftMarketUp, combinedIxs,
    steps: [{
      step: 'sandbox-init', title: 'Initialize isolated LiteSVM Sandbox VM (' + (scenario === 'profit' ? 'Profit Scenario' : 'Loss Regression') + ')', protocol: 'LiteSVM',
      result: 'local VM ready',
      note: 'Loaded deployed Kamino, Phoenix and Ember programs. Funded fixture wallet with 1.00000000 synthetic SPYx, 0.000000 USDC and 110.0000 SOL (10 SOL Rise fixture + 100 SOL local gas).',
    }],
  }
  return exportState(active)
}

function formatStep(step: string, title: string, protocol: SandboxStepRecord['protocol'], observed: ReturnType<typeof transact>, before?: unknown, after?: unknown, note?: string): SandboxStepRecord {
  const exec = observed.execution ?? observed.simulation
  return {
    step, title, protocol, result: observed.result, bytes: observed.bytes,
    units: exec ? exec.units.toString() : undefined,
    logs: exec?.logs, before, after, note,
  }
}

async function openPosition(): Promise<SandboxState> {
  if (!active || active.stage !== 'ready') throw new Error('Sandbox must be initialized in ready state before opening.')
  const s = active
  const candidate = [...s.combinedIxs, ...s.phoenixOpening(BORROW_USDC)]
  const reject = [...candidate, ...s.phoenixWithdraw(1n)]
  const lookups = createLocalLookupTable(s.simulation, reject, s.signer)
  if (!lookups.table) throw new Error('Opening ALT setup failed.')
  const table = [lookups.table]
  const writable = [...new Set(reject.flatMap(ix => ix.keys.filter(m => m.isWritable && !m.pubkey.equals(s.signer.publicKey)).map(m => address(m.pubkey.toBase58()))))]
  const beforeRollback = state(s.simulation, writable)
  const feeBefore = s.simulation.getBalance(s.owner.address) ?? 0n
  const rollback = transact(s.simulation, reject, s.signer, [s.signer], 'check-rollback', table)
  const afterRollback = state(s.simulation, writable)
  const feeAfter = s.simulation.getBalance(s.owner.address) ?? 0n
  const rLogs = rollback.execution?.logs ?? []
  if (rollback.result !== 'expected local failure' || !rLogs.some(l => l.includes('WithdrawDepositCooldownActive')) || pretty(beforeRollback) !== pretty(afterRollback)) {
    throw new Error('Rollback check failed before atomic opening.')
  }
  s.steps.push(formatStep('cross-program rollback', 'Verify atomic rollback on Phoenix cooldown failure', 'Kamino + Phoenix', rollback,
    { accountsChecked: writable.length, payerLamports: feeBefore.toString() },
    { accountsPreserved: writable.length, payerFeeLamports: (feeBefore - feeAfter).toString() },
    'Forced Phoenix withdrawal failed with WithdrawDepositCooldownActive; all ' + writable.length + ' writable accounts rolled back cleanly.'))

  const beforeOpen = readBalances(s)
  const execution = transact(s.simulation, candidate, s.signer, [s.signer], 'execute', table)
  const afterOpen = readBalances(s)
  s.steps.push(formatStep('cross-program atomic opening', 'Borrow 10 USDC on Kamino & open 0.01 SOL long on Phoenix (1 atomic tx)', 'Kamino + Phoenix',
    execution, beforeOpen, afterOpen, 'Single ALT v0 transaction committed both Kamino loan and Phoenix perp fill; 0 intermediate USDC left in wallet.'))
  if (execution.result !== 'local execution confirmed' || afterOpen.phoenixPositionLots !== '1' || afterOpen.usdcRaw !== '0') {
    throw new Error('Atomic opening did not commit both protocol states.')
  }
  s.stage = 'open'
  return exportState(s)
}

async function closeAndRepay(): Promise<SandboxState> {
  if (!active || active.stage !== 'open') throw new Error('Open a position before closing and repaying.')
  const s = active
  const budget = ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 })
  if (s.scenario === 'profit') {
    const shifted = transact(s.simulation, [budget, ...s.shiftMarketUp()], s.makerSigner)
    s.steps.push(formatStep('controlled-market-shift', 'Controlled test market: fixture maker posts $165.00 SOL bid', 'Phoenix', shifted,
      { maker: s.makerSigner.publicKey.toBase58(), priorPriceUsd: '~150.00' }, { makerBidUsd: '165.00', sizeSol: '0.05' },
      'Controlled local test market shift using fixture orderbookTrader so reduce-only close fills above entry (not live market profit).'))
    if (shifted.result !== 'local execution confirmed') throw new Error('Controlled test market shift failed on Phoenix orderbook.')
  }
  const beforeClose = readBalances(s)
  const closed = transact(s.simulation, [budget, s.phoenixClose], s.signer)
  const afterClose = readBalances(s)
  s.steps.push(formatStep('closeReduceOnly', 'Close Phoenix SOL-PERP position (reduce-only)', 'Phoenix', closed, beforeClose, afterClose))
  if (closed.result !== 'local execution confirmed' || afterClose.phoenixPositionLots !== '0') {
    throw new Error('Phoenix reduce-only close did not confirm.')
  }
  const withdrawable = BigInt(afterClose.phoenixMarginRaw)
  if (withdrawable <= 0n) throw new Error('No confirmed Phoenix proceeds available to withdraw.')
  const earliest = cooldownSlot(s)
  const curSlot = s.simulation.getClock().slot
  if (earliest && curSlot < earliest) {
    s.simulation.warpToSlot(earliest)
    s.steps.push({
      step: 'withdrawal cooldown', title: 'Advance local VM slot past Phoenix deposit cooldown', protocol: 'Phoenix',
      result: 'local VM warped', before: { slot: curSlot.toString() }, after: { slot: earliest.toString() },
      note: 'Phoenix enforces depositCooldownPeriodInSlots before margin withdrawal.',
    })
  }
  const beforeWithdraw = readBalances(s)
  const withdrawn = transact(s.simulation, [budget, ...s.phoenixWithdraw(withdrawable)], s.signer)
  s.tradeProceedsRaw = withdrawable
  const afterWithdraw = readBalances(s)
  s.steps.push(formatStep('withdraw', 'Withdraw confirmed USDC proceeds from Phoenix', 'Phoenix', withdrawn, beforeWithdraw, afterWithdraw))
  if (withdrawn.result !== 'local execution confirmed') throw new Error('Phoenix withdrawal did not confirm.')

  const obl = readObligation(s)
  if (!obl) throw new Error('Missing local Kamino obligation.')
  const debt = BigInt(obl.getBorrows().at(0)?.amount.ceil().toFixed(0) ?? '0')
  const sessionUsdc = localTokenBalance(s.simulation, s.usdcAta)
  const plan = nextSolanaAction({
    confirmation: 'confirmed', exclusiveAccounts: true, collateralPledged: DEPOSIT_SPYX,
    outstandingDebt: debt, borrowedUsdc: BORROW_USDC, sessionUsdc, sessionMargin: 0n, positionLots: 0n, orderCheck: 'no-fill',
  }, 'settle')
  if (plan.kind !== 'repay') throw new Error('Unexpected settlement action: ' + plan.kind)
  const fullFromProceeds = sessionUsdc >= debt
  const repayAction = await KaminoAction.buildRepayTxns({
    kaminoMarket: s.forkMarket, owner: s.owner, obligation: obl, useV2Ixs: true, currentLedgerInstant: s.snapshot.instant,
    scopeRefreshConfig: undefined, includeAtaIxs: false, initUserMetadata: NON_INITIAL_META,
    reserveAddress: addresses.debtReserve, amount: fullFromProceeds ? U64_MAX : plan.amount.toString(),
  })
  const repayIxs = KaminoAction.actionToIxs(repayAction).map(fromKit)
  await mirrorInstructionAccounts(s.simulation, repayIxs, s.snapshot.instant.slot)
  const beforeRepay = readBalances(s)
  const repaid = transact(s.simulation, repayIxs, s.signer)
  const afterRepay = readBalances(s)
  s.steps.push(formatStep(fullFromProceeds ? 'repay' : 'repayAvailableProceeds',
    fullFromProceeds ? 'Repay full Kamino loan directly from trade proceeds (debt -> 0)' : 'Apply confirmed Phoenix USDC proceeds to Kamino loan',
    'Kamino', repaid, beforeRepay, afterRepay,
    fullFromProceeds
      ? 'Zero synthetic USDC top-up used; trade proceeds (' + fmt(withdrawable, 6) + ' USDC) cleared debt and left ' + afterRepay.usdcDisplay + ' USDC profit.'
      : 'Residual debt of ' + afterRepay.kaminoDebtDisplay + ' USDC keeps SPYx pledged until cleared.'))
  if (repaid.result !== 'local execution confirmed') throw new Error('Kamino repayment did not confirm.')

  if (fullFromProceeds && afterRepay.kaminoDebtRaw === '0') {
    const clearedObl = readObligation(s)
    if (!clearedObl) throw new Error('Missing Kamino obligation after full repayment.')
    const withdrawAction = await KaminoAction.buildWithdrawTxns({
      kaminoMarket: s.forkMarket, owner: s.owner, obligation: clearedObl, useV2Ixs: true, currentLedgerInstant: s.snapshot.instant,
      scopeRefreshConfig: undefined, includeAtaIxs: false, initUserMetadata: NON_INITIAL_META,
      reserveAddress: addresses.collateralReserve, amount: U64_MAX,
    })
    const withdrawIxs = KaminoAction.actionToIxs(withdrawAction).map(fromKit)
    await mirrorInstructionAccounts(s.simulation, withdrawIxs, s.snapshot.instant.slot)
    const beforeRelease = readBalances(s)
    const released = transact(s.simulation, withdrawIxs, s.signer)
    const afterRelease = readBalances(s)
    s.steps.push(formatStep('withdrawCollateral', 'Release pledged SPYx collateral from Kamino', 'Kamino', released, beforeRelease, afterRelease,
      'Returned ' + afterRelease.spyxDisplay + ' SPYx and kept ' + afterRelease.usdcDisplay + ' USDC net profit in the test wallet.'))
    if (released.result !== 'local execution confirmed' || BigInt(afterRelease.spyxRaw) < DEPOSIT_SPYX - 1n) {
      throw new Error('Kamino collateral release did not confirm.')
    }
    s.stage = 'completed'
    return exportState(s)
  }
  s.stage = BigInt(afterRepay.kaminoDebtRaw) > 0n ? 'residual_debt' : 'completed'
  return exportState(s)
}

async function repayResidualAndRelease(): Promise<SandboxState> {
  if (!active || active.stage !== 'residual_debt') throw new Error('Residual debt state is required before final repayment and release.')
  const s = active
  const obl = readObligation(s)
  if (!obl) throw new Error('Missing local Kamino obligation.')
  const debt = BigInt(obl.getBorrows().at(0)?.amount.ceil().toFixed(0) ?? '0')
  const curUsdc = localTokenBalance(s.simulation, s.usdcAta)
  if (curUsdc < debt) {
    const needed = debt - curUsdc + 1n
    addLocalTokenBalance(s.simulation, s.usdcAta, addresses.usdc, addresses.token, s.owner.address, curUsdc + needed)
    s.steps.push({
      step: 'local repayment top-up', title: 'Fund fixture test wallet with synthetic USDC for residual debt', protocol: 'LiteSVM',
      result: 'synthetic test wallet funded',
      before: { usdcRaw: curUsdc.toString() }, after: { usdcRaw: (curUsdc + needed).toString(), topUpRaw: needed.toString() },
      note: 'Explicit synthetic test wallet funding (not trade proceeds) to cover the residual ' + fmt(debt, 6) + ' USDC.',
    })
  }
  const repayAction = await KaminoAction.buildRepayTxns({
    kaminoMarket: s.forkMarket, owner: s.owner, obligation: obl, useV2Ixs: true, currentLedgerInstant: s.snapshot.instant,
    scopeRefreshConfig: undefined, includeAtaIxs: false, initUserMetadata: NON_INITIAL_META,
    reserveAddress: addresses.debtReserve, amount: U64_MAX,
  })
  const repayIxs = KaminoAction.actionToIxs(repayAction).map(fromKit)
  await mirrorInstructionAccounts(s.simulation, repayIxs, s.snapshot.instant.slot)
  const beforeRepay = readBalances(s)
  const repaid = transact(s.simulation, repayIxs, s.signer)
  const afterRepay = readBalances(s)
  s.steps.push(formatStep('repay', 'Repay residual debt in Kamino (debt -> 0)', 'Kamino', repaid, beforeRepay, afterRepay))
  if (repaid.result !== 'local execution confirmed' || afterRepay.kaminoDebtRaw !== '0') {
    throw new Error('Final Kamino repayment did not clear the obligation.')
  }

  const clearedObl = readObligation(s)
  if (!clearedObl) throw new Error('Missing Kamino obligation after repayment.')
  const withdrawAction = await KaminoAction.buildWithdrawTxns({
    kaminoMarket: s.forkMarket, owner: s.owner, obligation: clearedObl, useV2Ixs: true, currentLedgerInstant: s.snapshot.instant,
    scopeRefreshConfig: undefined, includeAtaIxs: false, initUserMetadata: NON_INITIAL_META,
    reserveAddress: addresses.collateralReserve, amount: U64_MAX,
  })
  const withdrawIxs = KaminoAction.actionToIxs(withdrawAction).map(fromKit)
  await mirrorInstructionAccounts(s.simulation, withdrawIxs, s.snapshot.instant.slot)
  const beforeRelease = readBalances(s)
  const released = transact(s.simulation, withdrawIxs, s.signer)
  const afterRelease = readBalances(s)
  s.steps.push(formatStep('withdrawCollateral', 'Release pledged SPYx collateral from Kamino', 'Kamino', released, beforeRelease, afterRelease,
    'Returned ' + afterRelease.spyxDisplay + ' SPYx (raw-unit-equivalent) to the isolated fixture wallet.'))
  if (released.result !== 'local execution confirmed' || BigInt(afterRelease.spyxRaw) < DEPOSIT_SPYX - 1n) {
    throw new Error('Kamino collateral release did not confirm.')
  }
  s.stage = 'completed'
  return exportState(s)
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity })
for await (const line of rl) {
  if (!line.trim()) continue
  let id = ''
  try {
    const req = JSON.parse(line) as { id: string; action: 'state' | 'reset' | 'open' | 'close' | 'release'; scenario?: SandboxScenario }
    id = req.id
    let data: SandboxState
    if (req.action === 'state') data = exportState(active)
    else if (req.action === 'reset') data = await initSandbox(req.scenario === 'loss' ? 'loss' : 'profit')
    else if (req.action === 'open') data = await openPosition()
    else if (req.action === 'close') data = await closeAndRepay()
    else if (req.action === 'release') data = await repayResidualAndRelease()
    else throw new Error('Unknown sandbox action.')
    process.stdout.write(JSON.stringify({ id, ok: true, data }) + '\n')
  } catch (error) {
    process.stdout.write(JSON.stringify({ id, ok: false, error: safeError(error), data: exportState(active) }) + '\n')
  }
}
