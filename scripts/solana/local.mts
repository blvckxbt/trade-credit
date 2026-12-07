import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { address, createSolanaRpcFromTransport, getTransactionDecoder, lamports } from '@solana/kit'
import type { Address, EncodedAccount, Instruction, RpcTransport } from '@solana/kit'
import { AddressLookupTableAccount, AddressLookupTableProgram, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from '@solana/web3.js'
import type { Keypair } from '@solana/web3.js'
import { FailedTransactionMetadata, LiteSVM } from 'litesvm'
import { fetchPrograms } from './binaries.mts'
import { readAccounts, readOnly } from './rpc.mts'

export function fromKit(instruction: Instruction) {
  return new TransactionInstruction({
    programId: new PublicKey(instruction.programAddress),
    keys: (instruction.accounts ?? []).map(account => ({
      pubkey: new PublicKey(account.address), isSigner: (account.role & 2) !== 0, isWritable: (account.role & 1) !== 0,
    })),
    data: Buffer.from(instruction.data ?? []),
  })
}

function compactLength(length: number) {
  return length < 128 ? 1 : length < 16_384 ? 2 : 3
}

export function inspectV0(
  instructions: TransactionInstruction[], payerKey: PublicKey, recentBlockhash = PublicKey.default.toBase58(),
  lookupTables: AddressLookupTableAccount[] = [],
) {
  const message = new TransactionMessage({ payerKey, recentBlockhash, instructions }).compileToV0Message(lookupTables)
  const ixBytes = message.compiledInstructions.reduce((sum, ix) => sum + 1 +
    compactLength(ix.accountKeyIndexes.length) + ix.accountKeyIndexes.length +
    compactLength(ix.data.length) + ix.data.length, 0)
  const signatures = message.header.numRequiredSignatures
  const keys = message.staticAccountKeys.length
  const lookups = message.addressTableLookups
  const lookupBytes = lookups.reduce((sum, table) => sum + 32 + compactLength(table.writableIndexes.length) +
    table.writableIndexes.length + compactLength(table.readonlyIndexes.length) + table.readonlyIndexes.length, compactLength(lookups.length))
  const bytes = compactLength(signatures) + signatures * 64 + 1 + 3 + compactLength(keys) + keys * 32 +
    32 + compactLength(message.compiledInstructions.length) + ixBytes + lookupBytes
  if (bytes <= 1232 && new VersionedTransaction(message).serialize().length !== bytes) {
    throw new Error('Wire length calculation differs from encoder.')
  }
  return { message, bytes, keys, signatures, fitsPacket: bytes <= 1232 }
}

export function state(svm: LiteSVM, keys: Address[]) {
  return Object.fromEntries(keys.map(key => {
    const account = svm.getAccount(key)
    return [key, account.exists ? {
      owner: account.programAddress, lamports: account.lamports, sha256: createHash('sha256').update(account.data).digest('hex'),
    } : null]
  }))
}

export function transact(svm: LiteSVM, instructions: TransactionInstruction[], payer: Keypair, signers = [payer],
    mode: 'execute' | 'simulate' | 'check-rollback' = 'execute', lookupTables: AddressLookupTableAccount[] = [],
    inspectPostAccounts?: (accounts: EncodedAccount[]) => unknown) {
  const { message, bytes, keys, fitsPacket } = inspectV0(instructions, payer.publicKey, svm.latestBlockhash(), lookupTables)
  if (!fitsPacket) return { bytes, keys, result: 'packet too large', simulation: null, execution: null }
  const transaction = new VersionedTransaction(message)
  transaction.sign(signers)
  const kitTransaction = getTransactionDecoder().decode(transaction.serialize())
  const simulated = svm.simulateTransaction(kitTransaction)
  const simulation = { logs: simulated.meta().logs(), units: simulated.meta().computeUnitsConsumed(),
    error: simulated instanceof FailedTransactionMetadata ? simulated.err() : null }
  if (simulated instanceof FailedTransactionMetadata && mode !== 'check-rollback') {
    return { bytes, keys, result: 'simulation failed', simulation, execution: null }
  }
  if (mode === 'simulate' && !(simulated instanceof FailedTransactionMetadata)) {
    return { bytes, keys, result: 'simulation passed', simulation, execution: null,
      projected: inspectPostAccounts?.(simulated.postAccounts()) }
  }
  if (mode === 'check-rollback' && !(simulated instanceof FailedTransactionMetadata)) {
    throw new Error('Rollback test did not simulate the expected failure.')
  }
  const executed = svm.sendTransaction(kitTransaction)
  if (executed instanceof FailedTransactionMetadata) {
    return { bytes, keys, result: mode === 'check-rollback' ? 'expected local failure' : 'local execution failed', simulation,
      execution: { logs: executed.meta().logs(), units: executed.meta().computeUnitsConsumed(), error: executed.err() } }
  }
  return { bytes, keys, result: 'local execution confirmed', simulation,
    execution: { logs: executed.logs(), units: executed.computeUnitsConsumed(), error: null } }
}

export function createLocalLookupTable(svm: LiteSVM, instructions: TransactionInstruction[], signer: Keypair) {
  const payer = signer.publicKey
  const recent = svm.getSlotHashes()[0]?.slot
  if (recent === undefined) throw new Error('Missing local slot hashes for ALT initialization.')
  const [create, key] = AddressLookupTableProgram.createLookupTable({ authority: payer, payer, recentSlot: recent })
  const setup = [transact(svm, [create], signer)]
  const lookup = [...new Set(instructions.flatMap(ix => ix.keys.filter(meta => !meta.isSigner)
    .map(meta => meta.pubkey.toBase58())))].map(value => new PublicKey(value))
  for (let offset = 0; offset < lookup.length && setup.at(-1)?.result === 'local execution confirmed'; offset += 20) {
    const extend = AddressLookupTableProgram.extendLookupTable({ authority: payer, payer, lookupTable: key,
      addresses: lookup.slice(offset, offset + 20) })
    setup.push(transact(svm, [extend], signer))
  }
  if (setup.some(step => step.result !== 'local execution confirmed')) return { table: null, setup }
  svm.warpToSlot(svm.getClock().slot + 1n)
  const account = svm.getAccount(address(key.toBase58()))
  if (!account.exists || account.programAddress !== AddressLookupTableProgram.programId.toBase58()) {
    throw new Error('Local lookup table not owned by the ALT program.')
  }
  return { table: new AddressLookupTableAccount({ key, state: AddressLookupTableAccount.deserialize(account.data) }), setup }
}

export async function addPrograms(svm: LiteSVM, ids: Address[], downloadMissing = false) {
  for (const id of ids) {
    if (svm.getAccount(id).exists) continue
    let bytes: Uint8Array
    try {
      bytes = await readFile(new URL('./.program-cache/' + id + '.so', import.meta.url))
    } catch (error) {
      if (!downloadMissing) throw error
      const [program] = await fetchPrograms([id])
      bytes = program.bytes
    }
    svm.addProgram(id, bytes)
  }
}

export async function mirrorInstructionAccounts(svm: LiteSVM, instructions: TransactionInstruction[], minContextSlot: bigint) {
  const ids = [...new Set(instructions.flatMap(ix => [ix.programId, ...ix.keys.map(key => key.pubkey)]
    .map(key => address(key.toBase58()))))].filter(id => !svm.getAccount(id).exists)
  if (!ids.length) return null
  const { slot, accounts } = await readAccounts(ids, minContextSlot)
  for (const account of accounts) {
    if (!account) continue
    if (account.executable) await addPrograms(svm, [account.address], true)
    else svm.setAccount({
      address: account.address, programAddress: account.owner, executable: false,
      lamports: account.lamports, data: account.data, space: BigInt(account.data.length),
    })
  }
  return slot
}

export function forkRpc(svm: LiteSVM) {
  const transport: RpcTransport = async <T,>(request: Parameters<RpcTransport>[0]) => {
    const payload = request.payload as { method: string; id: string; params: [string, { encoding?: string }] }
    if (payload.method === 'getAccountInfo' && payload.params?.[1]?.encoding === 'base64') {
      const account = svm.getAccount(address(payload.params[0]))
      if (account.exists) {
        const value = { data: [Buffer.from(account.data).toString('base64'), 'base64'],
          executable: account.executable, owner: account.programAddress, lamports: account.lamports,
          rentEpoch: 0n, space: account.space }
        return { jsonrpc: '2.0', id: payload.id, result: { context: { slot: svm.getClock().slot }, value } } as T
      }
    }
    return readOnly<T>(request)
  }
  return createSolanaRpcFromTransport(transport)
}

export function addLocalTokenBalance(svm: LiteSVM, ata: Address, mint: Address, tokenProgram: Address, owner: Address, amount: bigint) {
  const data = Buffer.alloc(165)
  new PublicKey(mint).toBuffer().copy(data)
  new PublicKey(owner).toBuffer().copy(data, 32)
  data.writeBigUInt64LE(amount, 64)
  data[108] = 1
  svm.setAccount({ address: ata, programAddress: tokenProgram, executable: false, data,
    lamports: lamports(svm.minimumBalanceForRentExemption(BigInt(data.length))),
    space: BigInt(data.length) })
}

export function localTokenBalance(svm: LiteSVM, ata: Address) {
  const account = svm.getAccount(ata)
  if (!account.exists || account.data.length < 165) return 0n
  return Buffer.from(account.data).readBigUInt64LE(64)
}
