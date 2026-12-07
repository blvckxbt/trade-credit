import { resolve } from 'node:path'
import { kaminoLocal } from './kamino-local.mts'
import { readKamino } from './markets.mts'
import { phoenixLocal } from './phoenix-local.mts'

const folder = resolve(process.argv[2] ?? '../../artifacts/evidence/solana')
const executeAtomic = process.argv[3] === '--execute-opening'
const suffix = executeAtomic ? 'competition' : 'joint'
const snapshot = await readKamino()
const completed = await phoenixLocal(resolve(folder, 'phoenix-' + suffix + '.json'), (simulation, signer, phoenix) =>
  kaminoLocal(resolve(folder, 'kamino-' + suffix + '.json'), { simulation, signer, phoenix, snapshot, executeAtomic }), snapshot.instant)
console.log(completed ? executeAtomic ? 'Atomic opening and sequential settlement executed in LiteSVM.' : 'Joint sequential workflow executed in LiteSVM.' : 'Joint proof incomplete; see evidence.')
if (!completed) process.exitCode = 1
