type Execution = {
  units: string
  logs: string[]
  error: unknown
}

export type LabEvent = {
  step: string
  result?: string
  bytes?: number
  execution?: Execution
  before?: unknown
  after?: unknown
}

export type LabTrace = { completed: boolean; events: LabEvent[] }
export type LabRun = { id: string; kamino: LabTrace; phoenix: LabTrace }
