import { writeFile } from 'node:fs/promises'
import { address, createNoopSigner, lamports } from '@solana/kit'
import { KaminoAction, KaminoMarket, KaminoObligation, Obligation, U64_MAX, VanillaObligation, getAssociatedTokenAddress } from '@kamino-finance/klend-sdk'
import type { Address } from '@solana/kit'
import { decodeTrader, PHOENIX_PROGRAM_ADDRESS } from '@ellipsis-labs/rise'
import { Keypair } from '@solana/web3.js'
import type { TransactionInstruction } from '@solana/web3.js'
import { LiteSVM } from 'litesvm'
import { addLocalTokenBalance, addPrograms, createLocalLookupTable, forkRpc, fromKit, inspectV0, localTokenBalance, mirrorInstructionAccounts, state, transact } from './local.mts'
import { readKamino } from './markets.mts'
import { nextSolanaAction } from '../../src/sdk/solana-sequence.ts'
import { addresses, pretty, readAccounts, rpcHost, safeError } from './rpc.mts'

export async function kaminoLocal(output: string, shared?: {
  simulation: LiteSVM
  signer: Keypair
  trade: (borrowed: bigint) => void
  snapshot: Awaited<ReturnType<typeof readKamino>>
  atomicTrade: (amount: bigint) => { instructions: TransactionInstruction[]; traderAddress: Address }
}) {
  const signer = shared?.signer ?? Keypair.generate()
  const events: unknown[] = []
  const actions: Record<string, unknown> = {}
  let completed = false
  try {
    const { market, instant, evidence } = shared?.snapshot ?? await readKamino()
    if (!evidence.collateralOraclePrice || evidence.collateralStatus !== 0 || evidence.debtStatus !== 0) {
      throw new Error('Kamino pair lacks active reserves or verified oracle price.')
    }
    const owner = createNoopSigner(address(signer.publicKey.toBase58()))
    const basicObligation = new VanillaObligation(addresses.klend)
    const common = {
      kaminoMarket: market, owner, useV2Ixs: true, currentLedgerInstant: instant, scopeRefreshConfig: undefined,
      includeAtaIxs: false, initUserMetadata: { skipInitialization: false, skipLutCreation: true },
    }
    const depositAmount = 100_000_000n
    const borrowAmount = 10_000_000n
    const deposit = await KaminoAction.buildDepositTxns({ ...common, obligation: basicObligation,
      reserveAddress: addresses.collateralReserve, amount: depositAmount.toString() })
    const obligationAddress = await deposit.getObligationPda()
    const combined = await KaminoAction.buildDepositAndBorrowTxns({ ...common, obligation: basicObligation,
      depositReserveAddress: addresses.collateralReserve, borrowReserveAddress: addresses.debtReserve,
      depositAmount: depositAmount.toString(), borrowAmount: borrowAmount.toString() })
    const [spyxAta, usdcAta] = await Promise.all([
      getAssociatedTokenAddress(addresses.spyx, owner.address, addresses.token2022),
      getAssociatedTokenAddress(addresses.usdc, owner.address, addresses.token),
    ])
    const simulation = shared?.simulation ?? new LiteSVM().withLogBytesLimit(40_000n)
    simulation.warpToSlot(instant.slot)
    const clock = simulation.getClock()
    clock.unixTimestamp = instant.blockTime
    simulation.setClock(clock)
    await addPrograms(simulation, [addresses.klend])
    simulation.airdrop(owner.address, lamports(100_000_000_000n))
    const { accounts } = await readAccounts([addresses.spyx, addresses.usdc], instant.slot)
    for (const token of accounts) {
      if (!token || token.executable) throw new Error('Missing local mint fixture.')
      if (shared && simulation.getAccount(token.address).exists) continue
      simulation.setAccount({ address: token.address, programAddress: token.owner, executable: false,
        lamports: token.lamports, data: token.data, space: BigInt(token.data.length) })
    }
    // Only the two ATAs of a freshly generated local signer are funded synthetically.
    addLocalTokenBalance(simulation, spyxAta, addresses.spyx, addresses.token2022, owner.address, depositAmount)
    if (!shared) addLocalTokenBalance(simulation, usdcAta, addresses.usdc, addresses.token, owner.address, 0n)
    else if (!simulation.getAccount(usdcAta).exists || localTokenBalance(simulation, usdcAta) !== 0n) {
      throw new Error('Joint fixture must start with an empty USDC account.')
    }
    const forkMarket = await KaminoMarket.loadWithReserves(forkRpc(simulation), market.state, market.reserves,
      addresses.market, 300, addresses.klend)
    const activeProps = { ...common, kaminoMarket: forkMarket }
    const toInstructions = (action: KaminoAction) => KaminoAction.actionToIxs(action).map(fromKit)
    const record = (label: string, action: KaminoAction) => {
      const instructions = toInstructions(action)
      const { message, ...detail } = inspectV0(instructions, signer.publicKey)
      actions[label] = { ...detail, instructionCount: message.compiledInstructions.length,
        labels: KaminoAction.actionToIxLabels(action), programs: instructions.map(ix => ix.programId.toBase58()) }
      return instructions
    }
    const getSnapshot = () => {
      const account = simulation.getAccount(obligationAddress)
      const raw = account.exists ? Obligation.decode(Buffer.from(account.data)) : null
      return {
        spyx: localTokenBalance(simulation, spyxAta), usdc: localTokenBalance(simulation, usdcAta),
        deposits: raw?.deposits.filter(entry => !entry.depositedAmount.isZero())
          .map(entry => ({ reserve: entry.depositReserve, cTokenAmount: entry.depositedAmount.toString() })) ?? [],
        borrows: raw?.borrows.filter(entry => !entry.borrowedAmountSf.isZero())
          .map(entry => ({ reserve: entry.borrowReserve, borrowedAmountSf: entry.borrowedAmountSf.toString() })) ?? [],
        accounts: state(simulation, [obligationAddress, spyxAta, usdcAta, addresses.collateralReserve, addresses.debtReserve]),
      }
    }
    const getObligation = () => {
      const account = simulation.getAccount(obligationAddress)
      if (!account.exists || account.programAddress !== addresses.klend) throw new Error('Missing local obligation.')
      const result = KaminoObligation.fromAccountData(new Map([[addresses.market, forkMarket]]), obligationAddress, account.data, instant)
      if (!result || result.state.owner !== owner.address || [...result.deposits.keys()].some(key => key !== addresses.collateralReserve) ||
          [...result.borrows.keys()].some(key => key !== addresses.debtReserve)) throw new Error('Unrelated obligation state.')
      return result
    }
    const run = async (label: string, action: KaminoAction) => {
      const instructions = record(label, action)
      const loadedAtSlot = await mirrorInstructionAccounts(simulation, instructions, instant.slot)
      const before = getSnapshot()
      const observed = transact(simulation, instructions, signer)
      const after = getSnapshot()
      events.push({ step: label, loadedAtSlot, before, after, ...observed })
      if (observed.result !== 'local execution confirmed') throw new Error('Kamino local proof stopped at ' + label)
      return after
    }
    const combinedIxs = record('depositAndBorrowCandidate', combined)
    const combinedSlot = await mirrorInstructionAccounts(simulation, combinedIxs, instant.slot)
    const combinedResult = transact(simulation, combinedIxs, signer, [signer], 'simulate')
    events.push({ step: 'Kamino-only combined alternative', loadedAtSlot: combinedSlot,
      ...combinedResult, committedUsdc: localTokenBalance(simulation, usdcAta) })
    if (shared) {
      try {
        const phoenix = shared.atomicTrade(borrowAmount)
        const candidate = [...combinedIxs, ...phoenix.instructions]
        const lookups = createLocalLookupTable(simulation, candidate, signer)
        if (!lookups.table) events.push({ step: 'cross-program ALT probe', setup: lookups.setup, result: 'ALT setup failed' })
        else {
          const concurrent = transact(simulation, candidate, signer, [signer], 'simulate', [lookups.table], accounts => {
            const quoteAccount = accounts.find(account => account.address === usdcAta)
            const perpetual = accounts.find(account => account.address === phoenix.traderAddress &&
              account.programAddress === PHOENIX_PROGRAM_ADDRESS)
            const debtState = accounts.find(account => account.address === obligationAddress && account.programAddress === addresses.klend)
            return {
              usdc: quoteAccount && Buffer.from(quoteAccount.data).readBigUInt64LE(64),
              loanDebts: debtState && Obligation.decode(Buffer.from(debtState.data)).borrows
                .filter(borrow => !borrow.borrowedAmountSf.isZero()).map(borrow => borrow.borrowedAmountSf.toString()),
              positionLots: perpetual && decodeTrader(Buffer.from(perpetual.data)).positions.entries.map(position => position.value.baseLotPosition),
            }
          })
          events.push({ step: 'cross-program ALT probe', lookupTable: lookups.table.key.toBase58(), setup: lookups.setup,
            ...concurrent, committedState: getSnapshot() })
        }
      } catch (error) {
        events.push({ step: 'cross-program ALT probe', error: safeError(error) })
      }
    }
    await run('deposit', deposit)
    const nonInitialMetadata = { skipInitialization: true, skipLutCreation: true }
    const borrow = await KaminoAction.buildBorrowTxns({ ...activeProps, obligation: getObligation(),
      initUserMetadata: nonInitialMetadata, reserveAddress: addresses.debtReserve, amount: borrowAmount.toString() })
    const borrowed = await run('borrow', borrow)
    if (borrowed.usdc <= 0n || borrowed.borrows.length !== 1) throw new Error('Borrow produced no confirmed USDC and debt.')
    if (shared) shared.trade(borrowed.usdc)
    const getDebt = () => BigInt(getObligation().getBorrows().at(0)?.amount.ceil().toFixed(0) ?? '0')
    const confirmedState = () => ({ confirmation: 'confirmed', exclusiveAccounts: true, collateralPledged: depositAmount,
      outstandingDebt: getDebt(), borrowedUsdc: borrowed.usdc, sessionUsdc: localTokenBalance(simulation, usdcAta),
      sessionMargin: 0n, positionLots: 0n, orderCheck: 'no-fill' } as const)
    const afterTrade = confirmedState()
    const firstRepayment = nextSolanaAction(afterTrade, 'settle')
    if (shared && firstRepayment.kind === 'repay' && firstRepayment.amount < afterTrade.outstandingDebt) {
      const partial = await KaminoAction.buildRepayTxns({ ...activeProps, obligation: getObligation(),
        initUserMetadata: nonInitialMetadata, reserveAddress: addresses.debtReserve, amount: firstRepayment.amount.toString() })
      await run('repayAvailableProceeds', partial)
      const residual = nextSolanaAction(confirmedState(), 'settle')
      if (residual.kind !== 'residualDebt') throw new Error('Expected outstanding debt after loss.')
      events.push({ step: 'residual debt', amount: residual.amount, collateralStillPledged: true })
    }
    const beforeTopUp = confirmedState()
    if (beforeTopUp.sessionUsdc < beforeTopUp.outstandingDebt || !shared) {
      const needed = shared ? beforeTopUp.outstandingDebt - beforeTopUp.sessionUsdc + 1n : 1_000_000n
      addLocalTokenBalance(simulation, usdcAta, addresses.usdc, addresses.token, owner.address, beforeTopUp.sessionUsdc + needed)
      events.push({ step: 'local repayment top-up', amount: needed, note: 'Explicit synthetic wallet funding, not trade proceeds.' })
    }
    const confirmed = confirmedState()
    const next = nextSolanaAction(confirmed, 'settle')
    if (next.kind !== 'repay' || next.amount !== confirmed.outstandingDebt) {
      throw new Error('Repay-all requires confirmed session funds and debt.')
    }
    const repay = await KaminoAction.buildRepayTxns({ ...activeProps, obligation: getObligation(),
      initUserMetadata: nonInitialMetadata, reserveAddress: addresses.debtReserve, amount: U64_MAX })
    const repaid = await run('repay', repay)
    if (repaid.borrows.length || nextSolanaAction({ ...confirmed, outstandingDebt: 0n, sessionUsdc: repaid.usdc },
      'settle').kind !== 'release') throw new Error('Collateral stays locked until this obligation has zero debt.')
    const withdraw = await KaminoAction.buildWithdrawTxns({ ...activeProps, obligation: getObligation(),
      initUserMetadata: nonInitialMetadata, reserveAddress: addresses.collateralReserve, amount: U64_MAX })
    const released = await run('withdrawCollateral', withdraw)
    if (released.deposits.length || released.borrows.length || released.spyx < depositAmount - 1n) {
      throw new Error('Collateral release exceeded one raw unit of protocol rounding.')
    }
    events.push({ step: 'collateral release reconciliation', depositRaw: depositAmount,
      withdrawnRaw: released.spyx, roundingDeltaRaw: depositAmount - released.spyx })
    completed = true
  } catch (error) {
    events.push({ error: safeError(error) })
  } finally {
    await writeFile(output, pretty({ mode: shared ? 'Shared LiteSVM; Kamino clone using an explicitly synthetic USDC mint' : 'LiteSVM with public mainnet accounts and local-only wallet funding',
      rpcHost, completed, actions, events }) + '\n')
  }
  return completed
}
