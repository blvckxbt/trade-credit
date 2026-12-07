import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = resolve(process.argv[2] ?? join(root, 'artifacts/release'))
const staging = await mkdtemp(join(tmpdir(), 'trade-credit-sdk-'))
const packageDir = join(staging, 'package')
const consumer = join(staging, 'external-dex')
const run = (binary, args, cwd) => execFileSync(binary, args, { cwd, stdio: 'inherit' })
try {
  await mkdir(packageDir)
  await mkdir(consumer)
  await mkdir(output, { recursive: true })
  run(process.execPath, [
    join(root, 'node_modules/typescript/bin/tsc'), '--target', 'ES2022', '--module', 'NodeNext',
    '--moduleResolution', 'NodeNext', '--rootDir', 'src', '--outDir', join(packageDir, 'lib'),
    '--declaration', '--rewriteRelativeImportExtensions', '--strict',
    'src/sdk/index.ts', 'src/integrations/demo/index.ts',
  ], root)
  const manifest = {
    name: 'trade-credit-sdk', version: '0.1.0', private: true, type: 'module', files: ['lib'],
    exports: {
      '.': { types: './lib/sdk/index.d.ts', import: './lib/sdk/index.js' },
      './demo': { types: './lib/integrations/demo/index.d.ts', import: './lib/integrations/demo/index.js' },
    },
  }
  await writeFile(join(packageDir, 'package.json'), JSON.stringify(manifest, null, 2))
  run('npm', ['pack', '--ignore-scripts', '--cache', join(staging, 'cache'), '--pack-destination', output], packageDir)
  await writeFile(join(consumer, 'package.json'), JSON.stringify({ name: 'external-dex', type: 'module', private: true }))
  run('npm', ['install', '--offline', '--ignore-scripts', '--cache', join(staging, 'cache'), '--no-audit', '--no-fund',
    join(output, 'trade-credit-sdk-0.1.0.tgz')], consumer)
  await writeFile(join(consumer, 'index.mjs'), `
import assert from 'node:assert/strict'
import { nextSolanaAction, usdc } from 'trade-credit-sdk'
import { createDemo } from 'trade-credit-sdk/demo'
const sdk = createDemo().sdk
const quote = sdk.getCreditQuote({ side: 'long', leverage: 2, amount: 1000n * usdc })
const opening = await sdk.execute(sdk.prepareTrade(quote), () => true)
assert.equal(opening.ledger.position?.notional, 2000n * usdc)
const settled = await sdk.execute(sdk.prepareCloseAndRepay(), () => true)
assert.equal(settled.ledger.payout, 195n * usdc)
assert.deepEqual(nextSolanaAction({ exclusiveAccounts: true, confirmation: 'unknown',
  collateralPledged: 1n, outstandingDebt: 0n, borrowedUsdc: 0n, sessionUsdc: 0n,
  sessionMargin: 0n, positionLots: 0n, orderCheck: 'pending' }, 'open'), { kind: 'reconcile' })
console.log('External DEX package: quote, open, close/repay and unknown-state guard passed.')
`)
  run(process.execPath, ['index.mjs'], consumer)
} finally {
  await rm(staging, { recursive: true, force: true })
}
