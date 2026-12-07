import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { address, lamports } from '@solana/kit'
import type { Address } from '@solana/kit'
import {
  buildDepositIxsResolved, buildWithdrawIxsResolved, buildMarketOrderPacketFromMarketParams,
  buildPlaceMarketOrderIxResolved, decodeGlobalConfiguration, decodeTrader, getAssociatedTokenAccountAddress, EMBER_PROGRAM_ADDRESS, PHOENIX_PROGRAM_ADDRESS, OrderFlags, Side,
} from '@ellipsis-labs/rise'
import type { BuildDepositIxsResolvedInput, BuildPlaceMarketOrderIxResolvedInput, BuildWithdrawIxsResolvedInput } from '@ellipsis-labs/rise'
import { ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, TransactionInstruction } from '@solana/web3.js'
import { LiteSVM } from 'litesvm'
import { addPrograms, fromKit, inspectV0, localTokenBalance, state, transact } from './local.mts'
import { addresses, pretty, safeError } from './rpc.mts'

type FixtureInstruction = { name: string; programId: string; accounts: { pubkey: string; isSigner: boolean; isWritable: boolean }[]; dataBase64: string }
type Fixture = {
  schemaVersion: number; keypairBaseSeed: string
  addresses: Record<string, string | string[]>
  mints: { name: string; pubkey: string }[]
  signers: { name: string; seed: string; pubkey: string; initialLamports?: number }[]
  actors: { name: string; signer: string; pubkey: string; traderAccount: string; fakeUsdcTokenAccount: string; phoenixTokenAccount: string }[]
  markets: { symbol: string; orderbook: string; spline: string; baseLotDecimals: number; tickSizeInQuoteLotsPerBaseLot: number }[]
  setupTransactions: { name: string; signerSeeds: string[]; instructions: FixtureInstruction[] }[]
}

function fixtureIx(ix: FixtureInstruction, replace: Map<string, Address>) {
  return new TransactionInstruction({ programId: new PublicKey(ix.programId), data: Buffer.from(ix.dataBase64, 'base64'),
    keys: ix.accounts.map(meta => ({ pubkey: new PublicKey(replace.get(meta.pubkey) ?? meta.pubkey), isWritable: meta.isWritable, isSigner: meta.isSigner })) })
}

export interface JointPhoenix {
  traderAddress: Address
  opening: (amount: bigint) => TransactionInstruction[]
  close: TransactionInstruction
  withdraw: (amount: bigint) => TransactionInstruction[]
  availableAt: () => bigint
  settle: (borrowed: bigint, opened?: boolean) => void
}

export async function phoenixLocal(output: string, connectLoan?: (
  simulation: LiteSVM, signer: Keypair, phoenix: JointPhoenix,
) => Promise<boolean>, fixtureClock?: { slot: bigint; blockTime: bigint }) {
  const events: unknown[] = []
  const actions: Record<string, unknown> = {}
  let completed = false
  try {
    const fixture = JSON.parse(await readFile(new URL(import.meta.resolve('@ellipsis-labs/rise/test-fixtures/default-localnet.json')), 'utf8')) as Fixture
    if (fixture.schemaVersion !== 1 || fixture.keypairBaseSeed !== 'rise-sdk-localnet-v1') throw new Error('Unrecognized public Rise fixture.')
    const simulation = new LiteSVM().withLogBytesLimit(40_000n)
    simulation.warpToSlot(fixtureClock?.slot ?? 0n)
    if (fixtureClock) {
      const clock = simulation.getClock()
      clock.unixTimestamp = fixtureClock.blockTime
      simulation.setClock(clock)
    }
    await addPrograms(simulation, [PHOENIX_PROGRAM_ADDRESS, EMBER_PROGRAM_ADDRESS])
    const keys = new Map<string, Keypair>()
    for (const signer of fixture.signers) {
      const pair = Keypair.fromSeed(createHash('sha256').update(fixture.keypairBaseSeed + '-' + signer.seed).digest())
      if (pair.publicKey.toBase58() !== signer.pubkey) throw new Error('Fixture signer does not match public derivation.')
      keys.set(signer.pubkey, pair)
      if (signer.initialLamports) simulation.airdrop(address(signer.pubkey), lamports(BigInt(signer.initialLamports)))
    }
    const payerDefinition = fixture.signers.find(item => item.name === 'payer')!
    const payer = keys.get(payerDefinition.pubkey)!
    const actor = fixture.actors.find(item => item.name === 'taker0')!
    const signingKey = keys.get(actor.pubkey)!
    const market = fixture.markets.find(item => item.symbol === 'SOL')!
    const baseConfig = fixture.addresses
    const make = <T extends Address>(name: string) => address(baseConfig[name] as string) as T

    type Exchange = BuildWithdrawIxsResolvedInput['exchange']
    const replacement = new Map<string, Address>()
    const fakeMint = fixture.mints.find(mint => mint.name === 'fakeUsdc')!.pubkey
    if (connectLoan) {
      // Test-genesis allocation only. The official fixture initializes this mint inside LiteSVM.
      replacement.set(fakeMint, addresses.usdc)
      for (const item of fixture.actors) {
        const ata = await getAssociatedTokenAccountAddress(address(item.pubkey), addresses.usdc as Exchange['usdcMint'])
        replacement.set(item.fakeUsdcTokenAccount, ata)
      }
      simulation.setAccount({ address: addresses.usdc, programAddress: addresses.token, executable: false,
        lamports: lamports(simulation.minimumBalanceForRentExemption(82n)), data: new Uint8Array(82), space: 82n })
      events.push({ step: 'joint fixture mint', address: addresses.usdc,
        note: 'Local-only fresh SPL mint at the canonical address. Fixture mint authority and maker funds are synthetic.' })
    }
    const skipped = new Set(connectLoan ? [
      'createFakeUsdcMintAccount', 'mintTaker0FakeUsdc', 'emberDepositTaker0', 'depositTaker0PhoenixCollateral',
    ] : [])
    const runFixture = (step: Fixture['setupTransactions'][number]) => {
      const instructions = step.instructions.filter(ix => !skipped.has(ix.name)).map(ix => fixtureIx(ix, replacement))
      const sizing = inspectV0(instructions, payer.publicKey)
      const batches = sizing.fitsPacket ? [instructions] : instructions.map(ix => [ix])
      if (batches.length > 1) events.push({ step: step.name, result: 'fixture split to fit packet', bytes: sizing.bytes })
      for (const [index, batch] of batches.entries()) {
        const required = new Set([payer.publicKey.toBase58(), ...batch.flatMap(ix => ix.keys
          .filter(meta => meta.isSigner).map(meta => meta.pubkey.toBase58()))])
        const keypairs = [...required].map(key => {
          const pair = keys.get(key)
          if (!pair) throw new Error('Unhandled fixture signer for ' + step.name)
          return pair
        })
        const observed = transact(simulation, batch, payer, keypairs)
        events.push({ step: batches.length > 1 ? step.name + '/' + index : step.name, ...observed })
        if (observed.result !== 'local execution confirmed') throw new Error('Fixture setup stopped at ' + step.name + ': ' + observed.result)
      }
    }

    for (const step of fixture.setupTransactions) runFixture(step)

    const exchange: Exchange = {
      phoenixProgramAddress: PHOENIX_PROGRAM_ADDRESS, logAuthorityAddress: make('logAuthority'),
      globalConfigurationAddress: make('globalConfig'), perpAssetMap: make('perpAssetMap'),
      globalVault: make('globalVault'), withdrawQueue: make('withdrawQueue'),
      emberState: make('emberState'), emberVault: make('emberVault'),
      canonicalMint: address(fixture.mints.find(mint => mint.name === 'phoenixCollateral')!.pubkey) as Exchange['canonicalMint'],
      usdcMint: (replacement.get(fakeMint) ?? address(fakeMint)) as Exchange['usdcMint'],
      globalTraderIndex: (baseConfig.globalTraderIndex as string[]).map(address) as Exchange['globalTraderIndex'],
      activeTraderBuffer: (baseConfig.activeTraderBuffer as string[]).map(address) as Exchange['activeTraderBuffer'],
    }
    type Trader = BuildDepositIxsResolvedInput['trader']
    const trader: Trader = {
      authority: address(actor.pubkey) as Trader['authority'],
      traderAccount: address(actor.traderAccount) as Trader['traderAccount'],
      usdcTokenAccount: (replacement.get(actor.fakeUsdcTokenAccount) ?? address(actor.fakeUsdcTokenAccount)) as Trader['usdcTokenAccount'],
      phoenixTokenAccount: address(actor.phoenixTokenAccount) as Trader['phoenixTokenAccount'],
    }
    type Market = BuildPlaceMarketOrderIxResolvedInput['market']
    const marketContext = {
      marketAddress: address(market.orderbook) as Market['marketAddress'],
      splineCollection: address(market.spline) as Market['splineCollection'],
    }
    const getTrader = () => {
      const account = simulation.getAccount(trader.traderAccount)
      if (!account.exists || account.programAddress !== PHOENIX_PROGRAM_ADDRESS) throw new Error('Missing local trader account.')
      return decodeTrader(account.data)
    }
    const getState = () => {
      const account = getTrader()
      return { collateralQuoteLots: account.state.quoteLotCollateral, usdc: localTokenBalance(simulation, trader.usdcTokenAccount),
        positions: account.positions.entries.filter(entry => entry.value.baseLotPosition !== 0n),
        accounts: state(simulation, [trader.traderAccount, trader.usdcTokenAccount, trader.phoenixTokenAccount]) }
    }
    function order(side: Side, baseUnits: string, close: boolean) {
      const orderPacket = buildMarketOrderPacketFromMarketParams({
        side, baseUnits, minBaseUnitsToFill: baseUnits,
        priceLimitUsd: side === Side.Bid ? '151' : '149',
        orderFlags: close ? OrderFlags.ReduceOnly : OrderFlags.None,
      }, { tickSize: market.tickSizeInQuoteLotsPerBaseLot, baseLotsDecimals: market.baseLotDecimals })
      return fromKit(buildPlaceMarketOrderIxResolved({ exchange, market: marketContext, trader, orderPacket }))
    }
    const baseUnits = connectLoan ? '0.01' : '1.00'
    const open = order(Side.Bid, baseUnits, false)
    const close = order(Side.Ask, baseUnits, true)
    const deposit = (amount: bigint) => buildDepositIxsResolved({ exchange, trader, amount }).instructions.map(fromKit)
    const withdraw = (amount: bigint) => buildWithdrawIxsResolved({ exchange, trader, amount }).instructions.map(fromKit)
    function availableAt() {
      const account = simulation.getAccount(exchange.globalConfigurationAddress)
      if (!account.exists) throw new Error('Missing fixture exchange configuration.')
      const configuration = decodeGlobalConfiguration(account.data)
      return getTrader().lastDepositSlot + configuration.depositCooldownPeriodInSlots + 1n
    }
    function trade(amount: bigint, opened = false) {
      const base = getState()
      if (connectLoan && !opened && (base.collateralQuoteLots !== 0n || base.positions.length || base.usdc !== amount)) {
        throw new Error('Joint fixture trader may fund margin only with confirmed borrowed USDC.')
      }
      if (!opened) {
        const crossStage = [ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), ...deposit(amount), open]
        const combined = transact(simulation, crossStage, signingKey, [signingKey], 'simulate')
        events.push({ step: 'Phoenix-only deposit and open', ...combined })
        const beforeRollback = getState()
        const impossibleTransfer = SystemProgram.transfer({ fromPubkey: signingKey.publicKey, toPubkey: payer.publicKey,
          lamports: (simulation.getBalance(trader.authority) ?? 0n) + 1_000_000_000n })
        const rollback = transact(simulation, [...crossStage, impossibleTransfer],
          signingKey, [signingKey], 'check-rollback')
        const afterRollback = getState()
        if (rollback.result !== 'expected local failure' ||
            !rollback.execution?.logs.some(line => line.includes('insufficient lamports')) ||
            pretty(beforeRollback) !== pretty(afterRollback)) {
          throw new Error('Rollback did not preserve the position and token accounts.')
        }
        events.push({ step: 'Phoenix rollback on later instruction error', before: beforeRollback, after: afterRollback, ...rollback })
      }
      const startingCollateral = connectLoan ? 0n : base.collateralQuoteLots
      const stages = opened ? [['closeReduceOnly', [close]]] as const :
        [['deposit', deposit(amount)], ['open', [open]], ['closeReduceOnly', [close]]] as const
      function runStage(label: string, instructions: TransactionInstruction[]) {
        const { message, ...details } = inspectV0(instructions, signingKey.publicKey)
        actions[label] = { ...details, instructionCount: message.compiledInstructions.length,
          programs: instructions.map(ix => ix.programId.toBase58()) }
        const before = getState()
        const observed = transact(simulation, [ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), ...instructions], signingKey)
        const after = getState()
        events.push({ step: label, before, after, ...observed })
        if (observed.result !== 'local execution confirmed') throw new Error('Phoenix local proof stopped at ' + label)
        return after
      }
      for (const [label, instructions] of stages) {
        const before = getState()
        if (label === 'closeReduceOnly' && (before.positions.length !== 1 || before.positions[0].value.baseLotPosition !== (connectLoan ? 1n : 100n))) {
          throw new Error('Close size does not match the confirmed, single fixture position.')
        }
        const after = runStage(label, [...instructions])
        if (label === 'open' && after.positions.length !== 1) throw new Error('Confirmed open produced no position.')
        if (label === 'closeReduceOnly' && after.positions.length) throw new Error('Reduce-only close left an open position.')
      }
      const before = getState()
      const withdrawable = before.collateralQuoteLots - startingCollateral
      if (before.positions.length || withdrawable <= 0n) throw new Error('No confirmed session-only proceeds to withdraw.')
      const nextSlot = availableAt()
      if (simulation.getClock().slot < nextSlot) {
        events.push({ step: 'withdrawal cooldown', fromSlot: simulation.getClock().slot, toSlot: nextSlot })
        simulation.warpToSlot(nextSlot)
      }
      const withdrawn = runStage('withdraw', withdraw(withdrawable))
      if (withdrawn.collateralQuoteLots !== startingCollateral || withdrawn.usdc - before.usdc !== withdrawable) {
        throw new Error('Withdrawal did not preserve the unrelated fixture margin.')
      }
    }
    if (connectLoan) {
      if (!await connectLoan(simulation, signingKey, {
        opening: amount => [...deposit(amount), open],
        close, withdraw, availableAt, settle: trade, traderAddress: trader.traderAccount,
      })) throw new Error('Shared Kamino settlement did not complete.')
    } else trade(100_000_000n)
    completed = true
  } catch (error) {
    events.push({ error: safeError(error) })
  } finally {
    await writeFile(output, pretty({ mode: connectLoan ? 'Shared LiteSVM with adapted public Rise fixture' : 'LiteSVM with public Rise fixture', completed, actions, events }) + '\n')
  }
  return completed
}
