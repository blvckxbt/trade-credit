import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { LabTrace } from '../src/lab/types.ts'

const execute = promisify(execFile)
const localAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const executed = 'local execution confirmed'

export function localLab(root: string) {
  let running = false
  return async (request: IncomingMessage, response: ServerResponse) => {
    function finish(status: number, body: unknown) {
      response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      response.end(JSON.stringify(body))
    }

    const host = request.headers.host ?? ''
    const origin = request.headers.origin
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
        !localAddresses.has(request.socket.remoteAddress ?? '') || origin !== 'http://' + host) {
      finish(403, { error: 'The lab accepts same-origin requests on localhost only.' })
      return
    }
    if (request.method !== 'POST' || request.url !== '/api/local-lab' ||
        Number(request.headers['content-length'] ?? 0) !== 0 || request.headers['transfer-encoding']) {
      finish(400, { error: 'Use an empty POST to run the fixed fixture.' })
      return
    }
    if (running) {
      finish(409, { error: 'A local run is already in progress.' })
      return
    }

    running = true
    const id = randomUUID()
    const directory = resolve(root, 'artifacts/evidence/local-ui', id)
    try {
      await mkdir(directory, { recursive: true })
      await execute(process.execPath, ['--experimental-strip-types', 'joint.mts', directory, '--execute-opening'], {
        cwd: resolve(root, 'scripts/solana'),
        env: { TRADE_CREDIT_READ_RPC: process.env.TRADE_CREDIT_READ_RPC },
        timeout: 180_000, killSignal: 'SIGKILL', maxBuffer: 512_000,
      })
      const readTrace = async (venue: string): Promise<LabTrace> =>
        JSON.parse(await readFile(resolve(directory, venue + '-competition.json'), 'utf8')) as LabTrace
      const [kamino, phoenix] = await Promise.all([readTrace('kamino'), readTrace('phoenix')])
      const confirmed = (trace: LabTrace, steps: string[]) => trace.completed && steps.every(step =>
        trace.events.some(event => event.step === step && event.result === executed && event.execution?.error === null))
      if (!confirmed(kamino, ['cross-program atomic opening', 'repayAvailableProceeds', 'repay', 'withdrawCollateral']) ||
          !confirmed(phoenix, ['closeReduceOnly', 'withdraw'])) {
        throw new Error('The local opening or settlement did not commit.')
      }
      finish(200, { id, kamino, phoenix })
    } catch {
      finish(502, { error: 'Local execution did not complete. Check lab dependencies, program cache and RPC access. Existing partial traces are saved.',
        id })
    } finally { running = false }
  }
}
