import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

const browserPackages = new Set(['lucide-react', 'react', 'react-dom', 'scheduler'])
const contentPolicy = "default-src 'self'; connect-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'"

function staticDemoBoundary(): Plugin {
  return {
    name: 'trade-credit-static-demo-boundary',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentPolicy }, injectTo: 'head-prepend' }]
    },
    generateBundle(_options, bundle) {
      const included = new Set<string>()
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue
        for (const id of Object.keys(chunk.modules)) {
          if (id.includes('/scripts/solana/')) this.error('Solana lab module in browser build: ' + id)
          const parts = id.split('/node_modules/').at(-1)?.split('/')
          if (!id.includes('/node_modules/') || !parts) continue
          const name = parts[0].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
          if (!browserPackages.has(name)) this.error('Unexpected browser dependency: ' + name)
          included.add(name)
        }
      }
      this.info('Browser packages: ' + [...included].sort().join(', '))
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [staticDemoBoundary()],
  build: { rolldownOptions: { input: ['index.html', 'widget.html'] } },
})
