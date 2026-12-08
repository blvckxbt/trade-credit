import { defineConfig } from 'vite'
import type { Connect, Plugin } from 'vite'

const browserPackages = new Set(['lucide-react', 'react', 'react-dom', 'scheduler', '@wallet-standard/app'])
const contentPolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'"

function browserBoundary(): Plugin {
  return {
    name: 'trade-credit-browser-boundary',
    apply: 'build',
    transformIndexHtml(_html, { path }) {
      const connect = path === '/index.html' || path === '/wallet.html' ? "'self'" : "'none'"
      const content = contentPolicy + '; connect-src ' + connect
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content }, injectTo: 'head-prepend' }]
    },
    generateBundle(_options, bundle) {
      const included = new Set<string>()
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue
        for (const id of Object.keys(chunk.modules)) {
          if (/\/(scripts\/solana|src\/lab|server|api|functions)\//.test(id) && !id.includes('/node_modules/')) {
            this.error('Server or local lab module in browser build: ' + id)
          }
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

const balances: Connect.NextHandleFunction = (request, response, next) => {
  if (request.url?.split('?')[0] !== '/api/wallet-balances') return next()
  void import('./api/wallet-balances.ts').then(async ({ default: api }) => {
    const result = await api.fetch(new Request('http://localhost' + request.url, { method: request.method }))
    response.writeHead(result.status, Object.fromEntries(result.headers))
    response.end(await result.text())
  }).catch(next)
}

function localApis(enableLab: boolean): Plugin {
  return {
    name: 'trade-credit-local-apis',
    async configureServer(server) {
      server.middlewares.use(balances)
      if (enableLab) {
        const [{ localLab }, { localSandbox }] = await Promise.all([
          import('./server/local-lab.ts'),
          import('./server/local-sandbox.ts'),
        ])
        const run = localLab(server.config.root)
        const sandbox = localSandbox(server.config.root)
        server.httpServer?.once('close', () => sandbox.close())
        server.middlewares.use((request, response, next) => {
          const path = request.url?.split('?')[0] ?? ''
          if (path === '/api/local-lab') return void run(request, response)
          if (path === '/api/local-sandbox' || path.startsWith('/api/local-sandbox/')) return void sandbox.handle(request, response)
          return next()
        })
      }
    },
    configurePreviewServer(server) {
      server.middlewares.use(balances)
    },
  }
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [browserBoundary(), localApis(mode === 'lab')],
  build: { rolldownOptions: { input: ['index.html', 'widget.html', 'wallet.html', 'evidence.html'] } },
}))
