import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const files = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name)).sort()
for (const entrypoint of ['index.html', 'wallet.html', 'widget.html']) {
  assert.ok(files.includes(join('dist', entrypoint)), 'Missing browser entrypoint: ' + entrypoint)
}
const forbidden = {
  credentials: /-----BEGIN [^-]+PRIVATE KEY-----|(?:api[-_]?key|access[-_]?token)(?:=|%3D)[A-Za-z0-9_-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9_]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{25,}/i,
  'signing, RPC hosts and local lab': /sendRawTransaction|signAndSendTransaction|(?:solana:)?signTransaction|signMessage|simulateTransaction|signAllTransactions|requestAirdrop|mainnet\.helius-rpc\.com|api\.mainnet\.solana\.com|\/api\/local-lab|getTokenAccountsByOwner/i,
}
for (const file of files) {
  assert.match(file, /^dist\/(?:index\.html|wallet\.html|widget\.html|assets\/[A-Za-z0-9_-]+\.(?:css|js))$/,
    'Unexpected release asset')
  const bytes = await readFile(file)
  const contents = bytes.toString('utf8')
  for (const [label, pattern] of Object.entries(forbidden)) {
    assert.ok(!pattern.test(contents), label + ' detected in ' + file)
  }
  if (file.endsWith('.html')) {
    const policy = file.endsWith('/wallet.html') ? "connect-src 'self'" : "connect-src 'none'"
    assert.ok(contents.includes('Content-Security-Policy') && contents.replaceAll("&#39;", "'").includes(policy),
      'Restrict browser network connections in ' + file)
    assert.ok(!/<script[^>]+src=["'](?:[a-z]+:)?\/\//i.test(contents), 'External script in ' + file)
  }
  console.log(createHash('sha256').update(bytes).digest('hex') + '  ' + file)
}
console.log('Release contains demo and read-only wallet assets. Secret, signing, RPC host, local lab and CSP checks passed.')
