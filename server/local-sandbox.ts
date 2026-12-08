import { spawn } from 'node:child_process'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { SandboxScenario, SandboxState } from '../src/lab/sandbox-types.ts'

const localAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const postActions = new Map<string, 'reset' | 'open' | 'close' | 'release'>([
  ['/api/local-sandbox/reset', 'reset'],
  ['/api/local-sandbox/open', 'open'],
  ['/api/local-sandbox/close', 'close'],
  ['/api/local-sandbox/release', 'release'],
])

type WorkerReply = { id: string; ok: boolean; error?: string; data: SandboxState }

export function localSandbox(root: string) {
  let child: ChildProcessWithoutNullStreams | null = null
  let pending: { id: string; resolve: (r: WorkerReply) => void; reject: (e: Error) => void } | null = null
  let busy = false

  function ensureWorker() {
    if (child && !child.killed && child.exitCode === null) return child
    const proc = spawn(
      process.execPath,
      ['--disable-warning=ExperimentalWarning', '--experimental-strip-types', 'sandbox-worker.mts'],
      { cwd: resolve(root, 'scripts/solana'), env: { ...process.env }, stdio: ['pipe', 'pipe', 'pipe'] },
    )
    const rl = createInterface({ input: proc.stdout, crlfDelay: Infinity })
    rl.on('line', line => {
      if (!line.trim() || !pending) return
      try {
        const reply = JSON.parse(line) as WorkerReply
        if (reply.id === pending.id) { const p = pending; pending = null; p.resolve(reply) }
      } catch { /* ignore non-JSON stdout */ }
    })
    proc.on('exit', () => {
      if (pending) { const p = pending; pending = null; p.reject(new Error('Local LiteSVM worker exited unexpectedly.')) }
      if (child === proc) child = null
    })
    child = proc
    return proc
  }

  function callWorker(action: 'state' | 'reset' | 'open' | 'close' | 'release', scenario?: SandboxScenario) {
    const proc = ensureWorker()
    const id = randomUUID()
    return new Promise<WorkerReply>((resolveReply, rejectReply) => {
      const timer = setTimeout(() => {
        if (pending?.id === id) { pending = null; proc.kill('SIGKILL'); rejectReply(new Error('LiteSVM sandbox step timed out.')) }
      }, 180_000)
      pending = {
        id,
        resolve: r => { clearTimeout(timer); resolveReply(r) },
        reject: e => { clearTimeout(timer); rejectReply(e) },
      }
      proc.stdin.write(JSON.stringify({ id, action, ...(scenario ? { scenario } : {}) }) + '\n')
    })
  }

  function send(response: ServerResponse, status: number, body: unknown) {
    response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
    response.end(JSON.stringify(body))
  }

  return {
    close: () => { child?.kill('SIGTERM'); child = null },
    handle: async (request: IncomingMessage, response: ServerResponse) => {
      const host = request.headers.host ?? ''
      const origin = request.headers.origin
      const isLocalHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) && localAddresses.has(request.socket.remoteAddress ?? '')
      if (!isLocalHost || (request.method !== 'GET' && origin !== 'http://' + host)) {
        send(response, 403, { error: 'Sandbox API accepts same-origin requests on localhost only.' }); return
      }
      const parsedUrl = new URL(request.url ?? '/', 'http://localhost')
      const path = parsedUrl.pathname
      if (request.method === 'GET' && path === '/api/local-sandbox') {
        if (!child) { send(response, 200, { sessionId: '', scenario: 'profit', stage: 'uninitialized', rpcHost: '', balances: null, steps: [] }); return }
        if (busy) { send(response, 409, { error: 'A LiteSVM sandbox step is currently executing.' }); return }
        busy = true
        try { const r = await callWorker('state'); send(response, 200, r.data) }
        catch (e) { send(response, 502, { error: e instanceof Error ? e.message : 'Failed to read sandbox state.' }) }
        finally { busy = false }
        return
      }
      const action = request.method === 'POST' ? postActions.get(path) : undefined
      if (!action || Number(request.headers['content-length'] ?? 0) !== 0 || request.headers['transfer-encoding']) {
        send(response, 400, { error: 'Use an empty POST to /api/local-sandbox/{reset|open|close|release}.' }); return
      }
      if (busy) { send(response, 409, { error: 'A LiteSVM sandbox step is already in progress.' }); return }
      busy = true
      try {
        const scenarioParam = parsedUrl.searchParams.get('scenario')
        const scenario: SandboxScenario | undefined = scenarioParam === 'loss' ? 'loss' : scenarioParam === 'profit' ? 'profit' : undefined
        const reply = await callWorker(action, scenario)
        if (reply.data.sessionId) {
          const dir = resolve(root, 'artifacts/evidence/local-ui', reply.data.sessionId)
          await mkdir(dir, { recursive: true })
          await writeFile(resolve(dir, 'sandbox-trace.json'), JSON.stringify(reply.data, null, 2) + '\n')
        }
        send(response, reply.ok ? 200 : 502, reply.ok ? reply.data : { ...reply.data, error: reply.error ?? 'LiteSVM step failed.' })
      } catch (e) {
        send(response, 502, { error: e instanceof Error ? e.message : 'Local LiteSVM execution failed.' })
      } finally { busy = false }
    },
  }
}
