import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { mkdir, writeFile } from 'node:fs/promises'
import { getAddressDecoder } from '@solana/kit'
import type { Address } from '@solana/kit'
import { EMBER_PROGRAM_ADDRESS, PHOENIX_PROGRAM_ADDRESS } from '@ellipsis-labs/rise'
import { addresses, owned, pretty, readAccounts, rpcHost } from './rpc.mts'

export async function fetchPrograms(ids: Address[]) {
  const programs = await readAccounts(ids)
  const programData = programs.accounts.map(account => {
    if (!account?.executable || account.owner !== addresses.upgradeableLoader ||
        account.data.length !== 36 || account.data.readUInt32LE(0) !== 2) throw new Error('Invalid upgradeable program account.')
    return getAddressDecoder().decode(account.data.subarray(4))
  })
  const stable = await readAccounts(programData, programs.slot)
  return stable.accounts.map((account, index) => {
    const data = owned(account, addresses.upgradeableLoader)
    if (data.length < 50 || data.readUInt32LE(0) !== 3 ||
        !data.subarray(45, 49).equals(Buffer.from([0x7f, 0x45, 0x4c, 0x46]))) throw new Error('Invalid program-data ELF.')
    const bytes = data.subarray(45)
    return {
      address: ids[index], dataAddress: programData[index], deployedSlot: data.readBigUInt64LE(4),
      observedSlot: stable.slot, bytes, sha256: createHash('sha256').update(bytes).digest('hex'),
    }
  })
}

const cache = new URL('./.program-cache/', import.meta.url)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv[2]) {
  const results = await fetchPrograms([addresses.klend, PHOENIX_PROGRAM_ADDRESS, EMBER_PROGRAM_ADDRESS])
  await mkdir(cache, { recursive: true })
  const manifest = []
  for (const { bytes, ...info } of results) {
    await writeFile(new URL(info.address + '.so', cache), bytes)
    manifest.push({ ...info, length: bytes.length })
  }
  const output = pretty({ rpcHost, programs: manifest })
  await writeFile(process.argv[2], output + '\n')
  console.log(output)
}
