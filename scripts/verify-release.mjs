import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name)).sort()
const pinnedTraces = {
  'dist/evidence/litesvm-run.json': '4f3777456b01348e59b4761a5e239f17ef15f18c14d03eb4c3a3ee081b5088a9',
  'dist/evidence/profit-litesvm.json': '197384b68fca8c9c226d18eb17aa70c59e83c00494104583cb098d5d4d57a7be',
  'dist/evidence/loss-regression-litesvm.json': '4b081a2a239e596123dd9abc91c91535d96263bc3c1ed162e398bb6e48152ab4',
}
for (const file of ['dist/index.html', 'dist/widget.html', 'dist/evidence.html', ...Object.keys(pinnedTraces)]) {
  assert.ok(files.includes(file), 'Missing public file: ' + file)
}
const forbidden = {
  credentials: /-----BEGIN [^-]+PRIVATE KEY-----|(?:api[-_]?key|access[-_]?token)(?:=|%3D)[A-Za-z0-9_-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9_]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{25,}/i,
  'signing, RPC hosts and local lab': /sendRawTransaction|signAndSendTransaction|(?:solana:)?signTransaction|signMessage|simulateTransaction|signAllTransactions|requestAirdrop|mainnet\.helius-rpc\.com|api\.mainnet\.solana\.com|\/api\/local-(?:lab|sandbox)|getTokenAccountsByOwner/i,
}
for (const file of files) {
  assert.match(file, /^dist\/(?:index\.html|widget\.html|evidence\.html|evidence\/(?:litesvm-run|profit-litesvm|loss-regression-litesvm)\.json|assets\/[A-Za-z0-9_-]+\.(?:css|js))$/,
    'Unexpected release asset')
  const bytes = await readFile(file)
  const contents = bytes.toString('utf8')
  const hash = createHash('sha256').update(bytes).digest('hex')
  const expectedHash = pinnedTraces[file]
  for (const [label, pattern] of Object.entries(forbidden)) {
    if (expectedHash && label === 'signing, RPC hosts and local lab') continue
    assert.ok(!pattern.test(contents), label + ' detected in ' + file)
  }
  if (expectedHash) {
    assert.equal(hash, expectedHash,
      'The downloadable public trace changed after review: ' + file)
  }
  if (file.endsWith('.html')) {
    const policy = file.endsWith('/index.html') ? "connect-src 'self'" : "connect-src 'none'"
    assert.ok(contents.includes('Content-Security-Policy') && contents.replaceAll("&#39;", "'").includes(policy),
      'Restrict browser network connections in ' + file)
    assert.ok(!/<script[^>]+src=["'](?:[a-z]+:)?\/\//i.test(contents), 'External script in ' + file)
  }
  console.log(hash + '  ' + file)
}
console.log('Release checks passed for demo, read-only wallet and pinned technical evidence.')
