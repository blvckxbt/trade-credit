import { resolve } from 'node:path'
import { kaminoLocal } from './kamino-local.mts'
import { readKamino } from './markets.mts'
import { phoenixLocal } from './phoenix-local.mts'

const folder = resolve(process.argv[2] ?? '../../artifacts/evidence/solana')
const snapshot = await readKamino()
const completed = await phoenixLocal(resolve(folder, 'phoenix-joint.json'), (simulation, signer, trade, atomicTrade) =>
  kaminoLocal(resolve(folder, 'kamino-joint.json'), { simulation, signer, trade, snapshot, atomicTrade }), snapshot.instant)
console.log(completed ? 'Joint sequential workflow executed in one LiteSVM instance.' : 'Joint proof incomplete; see evidence.')
if (!completed) process.exitCode = 1
