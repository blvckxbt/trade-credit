import { resolve } from 'node:path'
import { kaminoLocal } from './kamino-local.mts'
import { phoenixLocal } from './phoenix-local.mts'

const output = resolve(process.argv[2] ?? '../../artifacts/evidence/solana')
const selected = process.argv[3]
const tasks = {
  kamino: () => kaminoLocal(resolve(output, 'kamino-litesvm.json')),
  phoenix: () => phoenixLocal(resolve(output, 'phoenix-litesvm.json')),
}
for (const [venue, run] of Object.entries(tasks)) {
  if (selected && venue !== selected) continue
  const completed = await run()
  console.log(venue, completed ? 'executed locally' : 'proof incomplete; see evidence')
  if (!completed) process.exitCode = 1
}
