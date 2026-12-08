import { cp, mkdir, rm } from 'node:fs/promises'
import { resolve } from 'node:path'

const output = resolve('artifacts/release/cloudflare-pages')
await rm(output, { recursive: true, force: true })
await mkdir(output, { recursive: true })
await cp('dist', output, { recursive: true })
await cp('cloudflare/pages', output, { recursive: true })
console.log('Cloudflare Pages static assets staged at artifacts/release/cloudflare-pages.')
