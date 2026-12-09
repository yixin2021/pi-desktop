import { randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  watch,
  writeFileSync,
  type FSWatcher
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import type { SubagentRun, SubagentRunDetail } from '../shared/protocol'

const SAFE_ID = /^[A-Za-z0-9._-]+$/

function agentDir(): string {
  const configured = process.env.PI_CODING_AGENT_DIR
  return configured ? configured.replace(/^~/, homedir()) : join(homedir(), '.pi', 'agent')
}

function artifactDir(sessionFile: string | null): string | null {
  if (!sessionFile) return null
  const root = join(agentDir(), 'sessions')
  const dir = join(dirname(sessionFile), 'subagent-artifacts')
  if (dir !== root && !dir.startsWith(`${root}${sep}`)) return null
  return dir
}

function tempRoots(): string[] {
  const configured = process.env.PI_SUBAGENTS_TEMP_ROOT?.trim()
  if (configured) return [resolve(configured)]
  try {
    return readdirSync(tmpdir())
      .filter((entry) => entry.startsWith('pi-subagents-'))
      .map((entry) => join(tmpdir(), entry))
  } catch {
    return []
  }
}

function asyncRoots(): string[] {
  return tempRoots()
    .map((root) => join(root, 'async-subagent-runs'))
    .filter((root) => existsSync(root))
}

function readJson(file: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

const TERMINAL_STATES = new Set(['complete', 'completed', 'failed', 'stopped', 'aborted'])

function statusMatchesSession(
  status: Record<string, unknown>,
  input: { sessionFile: string | null; sessionId: string | null }
): boolean {
  const raw = asString(status.sessionId)
  if (!raw) return false
  const sessionId = input.sessionId?.trim() ?? ''
  const sessionFile = input.sessionFile ?? ''
  return (
    (sessionId.length > 0 && raw === sessionId) ||
    (sessionFile.length > 0 && raw === sessionFile) ||
    (sessionFile.length > 0 && raw === basename(sessionFile, '.jsonl'))
  )
}

function statusToRunStatus(state: string): SubagentRun['status'] {
  if (state === 'running') return 'running'
  if (state === 'queued') return 'queued'
  if (state === 'paused') return 'paused'
  if (state === 'complete' || state === 'completed') return 'ok'
  if (state === 'failed') return 'failed'
  if (state === 'stopped' || state === 'aborted') return 'stopped'
  return 'unknown'
}

function toLiveRun(dir: string, status: Record<string, unknown>): SubagentRun {
  const steps = Array.isArray(status.steps)
    ? status.steps.filter((step): step is Record<string, unknown> => !!step && typeof step === 'object')
    : []
  const currentStep = Math.max(0, Math.min(asNumber(status.currentStep), Math.max(0, steps.length - 1)))
  const step = steps[currentStep] ?? steps[0] ?? {}
  const state = asString(status.state) || 'unknown'
  const startedAt = asNumber(status.startedAt)
  const lastUpdate = asNumber(status.lastUpdate) || startedAt
  const endedAt = asNumber(status.endedAt) || lastUpdate
  const totalTokens = asNumber(status.totalTokens)
  const totalCost = asNumber(status.totalCost)
  return {
    runId: asString(status.runId) || basename(dir),
    agent: asString(step.agent) || asString(status.mode) || 'subagent',
    task: asString(step.description) || asString(step.label),
    status: statusToRunStatus(state),
    exitCode: null,
    model: asString(status.requestedModel) || asString(status.model) || undefined,
    startedAt,
    endedAt,
    durationMs: Math.max(0, endedAt - startedAt),
    state,
    live: !TERMINAL_STATES.has(state),
    currentStep,
    stepCount: steps.length,
    lastUpdate,
    parentRunId:
      asString(status.parentWorkflowRunId) || asString(status.parentRunId) || undefined,
    childCount: Array.isArray(status.children) ? status.children.length : undefined,
    totalTokens: totalTokens || undefined,
    usage: {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
      cost: totalCost,
      turns: asNumber(status.turnCount)
    },
    changedFiles: [],
    commandsRun: [],
    residualRisks: [],
    reviewFindings: [],
    hasTranscript: false
  }
}

function liveStatuses(input: {
  sessionFile: string | null
  sessionId: string | null
}): Array<{ dir: string; status: Record<string, unknown> }> {
  const result: Array<{ dir: string; status: Record<string, unknown> }> = []
  for (const root of asyncRoots()) {
    let entries: string[] = []
    try {
      entries = readdirSync(root)
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!SAFE_ID.test(entry)) continue
      const dir = join(root, entry)
      const status = readJson(join(dir, 'status.json'))
      if (!status || !statusMatchesSession(status, input)) continue
      result.push({ dir, status })
    }
  }
  return result
}

function liveStatusForRun(runId: string): { dir: string; status: Record<string, unknown> } | null {
  if (!SAFE_ID.test(runId)) return null
  for (const root of asyncRoots()) {
    const dir = join(root, runId)
    const status = readJson(join(dir, 'status.json'))
    if (status && (asString(status.runId) || basename(dir)) === runId) return { dir, status }
  }
  return null
}

function readLiveOutput(dir: string): string {
  let entries: string[] = []
  try {
    entries = readdirSync(dir)
  } catch {
    return ''
  }
  const candidates = entries
    .filter((entry) => /^output-\d+\.log$/.test(entry) || /^subagent-log-.+\.md$/.test(entry))
    .map((entry) => {
      const file = join(dir, entry)
      try {
        return { file, mtime: statSync(file).mtimeMs }
      } catch {
        return null
      }
    })
    .filter((item): item is { file: string; mtime: number } => !!item)
    .sort((a, b) => b.mtime - a.mtime)
  if (candidates.length === 0) return ''
  try {
    const text = readFileSync(candidates[0].file, 'utf8')
    return text.length > 200_000 ? `${text.slice(-200_000)}\n…` : text
  } catch {
    return ''
  }
}

function writeAtomicJson(file: string, value: unknown): void {
  const dir = dirname(file)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const tmp = join(dir, `.${basename(file)}.${process.pid}.${Date.now()}.tmp`)
  try {
    writeFileSync(tmp, `${JSON.stringify(value)}\n`, { encoding: 'utf8', mode: 0o600 })
    renameSync(tmp, file)
  } catch (error) {
    try {
      rmSync(tmp, { force: true })
    } catch {
      // ignore cleanup failure
    }
    throw error
  }
}

export interface SubagentControlResult {
  ok: boolean
  error?: string
  state?: string
}

/**
 * pi-subagents 的异步 runner 通过 control/ 目录接收停止和插话请求。
 * 这是后台 runner 的跨进程控制面；前台运行没有 status.json，控制按钮不会出现。
 */
export function controlSubagentRun(input: {
  sessionFile: string | null
  sessionId: string | null
  runId: string
  action: 'stop' | 'steer'
  message?: string
}): SubagentControlResult {
  if (!SAFE_ID.test(input.runId)) return { ok: false, error: 'Invalid subagent run id' }
  const live = liveStatusForRun(input.runId)
  if (!live || !statusMatchesSession(live.status, input)) {
    return { ok: false, error: 'Subagent run is not active in this session' }
  }
  const state = asString(live.status.state)
  if (!['running', 'queued', 'paused'].includes(state)) {
    return { ok: false, error: `Subagent run is already ${state || 'finished'}` }
  }
  const controlDir = join(live.dir, 'control')

  if (input.action === 'stop') {
    if (existsSync(join(controlDir, 'stop-inbox-closed.json'))) {
      return { ok: false, error: 'The runner is shutting down; stop inbox is closed' }
    }
    const ts = Date.now()
    writeAtomicJson(join(controlDir, 'stop-requests', `${String(ts).padStart(13, '0')}-${randomUUID()}.json`), {
      type: 'stop',
      ts
    })
    return { ok: true, state: 'stopping' }
  }

  const message = String(input.message ?? '').trim()
  if (!message) return { ok: false, error: 'Steering message is required' }
  if (Buffer.byteLength(message, 'utf8') > 128 * 1024) {
    return { ok: false, error: 'Steering message is too large' }
  }
  if (existsSync(join(controlDir, 'steer-inbox-closed.json'))) {
    return { ok: false, error: 'The runner is shutting down; steering inbox is closed' }
  }
  const id = randomUUID()
  const ts = Date.now()
  writeAtomicJson(
    join(
      controlDir,
      'steer-requests',
      `${String(ts).padStart(13, '0')}-${Buffer.from(id).toString('base64url')}.json`
    ),
    { type: 'steer', id, ts, message, mode: 'steer' }
  )
  return { ok: true, state: 'delivered' }
}

function transcriptRange(file: string): { start: number; end: number } {
  if (!existsSync(file)) return { start: 0, end: 0 }
  try {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean)
    let start = 0
    let end = 0
    for (const line of lines) {
      try {
        const entry = JSON.parse(line)
        const ts = asNumber(entry.ts) || Date.parse(asString(entry.timestamp))
        if (!Number.isFinite(ts) || ts <= 0) continue
        if (!start || ts < start) start = ts
        if (ts > end) end = ts
      } catch {
        // 半行或损坏的记录跳过
      }
    }
    return { start, end }
  } catch {
    return { start: 0, end: 0 }
  }
}

function toRun(metaFile: string): SubagentRun | null {
  const meta = readJson(metaFile)
  if (!meta) return null
  const runId = asString(meta.runId)
  const agent = asString(meta.agent)
  if (!runId || !agent) return null
  const base = metaFile.slice(0, -'_meta.json'.length)
  const transcriptPath = asString(meta.transcriptPath) || `${base}_transcript.jsonl`
  const range = transcriptRange(transcriptPath)
  const endedAt = asNumber(meta.timestamp) || range.end
  const startedAt = range.start || endedAt
  const usage = (meta.usage ?? {}) as Record<string, unknown>
  const acceptance = (meta.acceptance ?? {}) as Record<string, unknown>
  const report = (acceptance.childReport ?? {}) as Record<string, unknown>
  const exitCode = typeof meta.exitCode === 'number' ? meta.exitCode : null
  return {
    runId,
    agent,
    task: asString(meta.task),
    status: exitCode === null ? 'unknown' : exitCode === 0 ? 'ok' : 'failed',
    exitCode,
    model: asString(meta.model) || undefined,
    startedAt,
    endedAt,
    durationMs: Math.max(0, endedAt - startedAt),
    usage: {
      input: asNumber(usage.input),
      output: asNumber(usage.output),
      cacheRead: asNumber(usage.cacheRead),
      cacheWrite: asNumber(usage.cacheWrite),
      cost: asNumber(usage.cost),
      turns: asNumber(usage.turns)
    },
    changedFiles: asStringArray(report.changedFiles),
    commandsRun: Array.isArray(report.commandsRun)
      ? report.commandsRun
          .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
          .map((item) => ({
            command: asString(item.command),
            result: asString(item.result),
            summary: asString(item.summary) || undefined
          }))
          .filter((item) => item.command)
      : [],
    residualRisks: asStringArray(report.residualRisks),
    reviewFindings: asStringArray(report.reviewFindings),
    diffSummary: asString(report.diffSummary) || undefined,
    manualNotes: asString(report.manualNotes) || undefined,
    hasTranscript: existsSync(transcriptPath)
  }
}

export function listSubagentRuns(input: {
  sessionFile: string | null
  sessionId: string | null
}): SubagentRun[] {
  const dir = artifactDir(input.sessionFile)
  const runsById = new Map<string, SubagentRun>()
  if (dir && existsSync(dir)) {
    const wanted = input.sessionId?.trim()
    for (const entry of readdirSync(dir)) {
      if (!entry.endsWith('_meta.json')) continue
      const file = join(dir, entry)
      const meta = readJson(file)
      if (!meta) continue
      if (wanted && asString(meta.parentSessionId) !== wanted) continue
      const run = toRun(file)
      if (run) runsById.set(run.runId, run)
    }
  }

  // 运行中的子代理还没有 _meta.json；把 pi-subagents 的实时 status.json 合并进来。
  for (const { dir: liveDir, status } of liveStatuses(input)) {
    const live = toLiveRun(liveDir, status)
    const existing = runsById.get(live.runId)
    if (!existing) {
      runsById.set(live.runId, live)
      continue
    }
    runsById.set(live.runId, {
      ...existing,
      live: live.live,
      state: live.state,
      currentStep: live.currentStep,
      stepCount: live.stepCount,
      lastUpdate: live.lastUpdate,
      parentRunId: live.parentRunId ?? existing.parentRunId,
      childCount: live.childCount ?? existing.childCount,
      totalTokens: live.totalTokens ?? existing.totalTokens,
      ...(existing.model ? {} : live.model ? { model: live.model } : {}),
      ...(existing.task === '[prompt redacted]' && live.task ? { task: live.task } : {})
    })
  }

  return [...runsById.values()].sort((a, b) => b.startedAt - a.startedAt)
}

function textOfContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .map((part) => {
      if (!part || typeof part !== 'object') return ''
      const block = part as Record<string, unknown>
      return block.type === 'text' ? asString(block.text) : ''
    })
    .filter(Boolean)
    .join('\n')
}

export function readSubagentRun(input: {
  sessionFile: string | null
  sessionId: string | null
  runId: string
  agent: string
}): SubagentRunDetail | null {
  if (!SAFE_ID.test(input.runId) || !SAFE_ID.test(input.agent)) return null
  const dir = artifactDir(input.sessionFile)
  if (!dir) return null
  const base = join(dir, `${input.runId}_${input.agent}`)
  if (!base.startsWith(`${dir}${sep}`)) return null
  const meta = readJson(`${base}_meta.json`)
  if (!meta) {
    const live = liveStatusForRun(input.runId)
    if (!live || !statusMatchesSession(live.status, input)) return null
    return {
      input: '',
      output: readLiveOutput(live.dir),
      transcript: []
    }
  }
  const wanted = input.sessionId?.trim()
  if (wanted && asString(meta.parentSessionId) !== wanted) return null
  const readText = (suffix: string): string => {
    const file = `${base}${suffix}`
    if (!existsSync(file)) return ''
    try {
      return readFileSync(file, 'utf8')
    } catch {
      return ''
    }
  }
  const transcript: SubagentRunDetail['transcript'] = []
  const raw = readText('_transcript.jsonl')
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue
    let entry: Record<string, unknown>
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    const message = (entry.message ?? {}) as Record<string, unknown>
    const role = asString(entry.role) || asString(message.role) || asString(entry.sourceEventType)
    const content = message.content
    const toolCalls: Array<{ name: string; args: string }> = []
    if (Array.isArray(content)) {
      for (const part of content) {
        if (!part || typeof part !== 'object') continue
        const block = part as Record<string, unknown>
        if (block.type !== 'toolCall') continue
        toolCalls.push({
          name: asString(block.name),
          args: JSON.stringify(block.arguments ?? {}).slice(0, 4000)
        })
      }
    }
    const text = asString(entry.text) || textOfContent(content)
    if (!text && toolCalls.length === 0) continue
    transcript.push({
      role,
      at: asNumber(entry.ts) || Date.parse(asString(entry.timestamp)) || 0,
      text,
      ...(toolCalls.length > 0 ? { toolCalls } : {})
    })
  }
  return {
    input: readText('_input.md'),
    output: readText('_output.md'),
    transcript
  }
}

export interface SubagentStatusUpdate {
  cwd: string
  runId: string
  state: string
  sessionId?: string
}

/**
 * pi-subagents 的异步 runner 会持续写 status.json。主进程只做“变化通知”，
 * 渲染层收到通知后按需重新拉取一次列表，避免每个面板各自定时轮询。
 */
export function startSubagentWatcher(
  onUpdate: (update: SubagentStatusUpdate) => void
): () => void {
  const signatures = new Map<
    string,
    { sig: string; cwd: string; runId: string; state: string; sessionId: string }
  >()
  const watchers = new Map<string, FSWatcher>()
  const timers = new Set<ReturnType<typeof setTimeout>>()
  let scanning = false
  let initialized = false
  let disposed = false

  const refreshWatchers = (): void => {
    for (const root of asyncRoots()) {
      if (watchers.has(root)) continue
      try {
        const watcher = watch(root, { recursive: true }, () => scan())
        watcher.on('error', () => {
          watcher.close()
          watchers.delete(root)
        })
        watchers.set(root, watcher)
      } catch {
        // 某些平台不支持 recursive watch；1.5s 的兜底扫描仍会工作
      }
    }
  }

  const scheduleRefresh = (update: SubagentStatusUpdate): void => {
    const timer = setTimeout(() => {
      timers.delete(timer)
      if (!disposed) onUpdate(update)
    }, 1200)
    timers.add(timer)
  }

  const scan = (): void => {
    if (disposed || scanning) return
    scanning = true
    try {
      refreshWatchers()
      const seen = new Set<string>()
      for (const root of asyncRoots()) {
        let entries: string[] = []
        try {
          entries = readdirSync(root)
        } catch {
          continue
        }
        for (const entry of entries) {
          if (!SAFE_ID.test(entry)) continue
          const statusPath = join(root, entry, 'status.json')
          let info
          try {
            info = statSync(statusPath)
          } catch {
            continue
          }
          seen.add(statusPath)
          const sig = `${info.size}:${info.mtimeMs}`
          const previous = signatures.get(statusPath)
          if (previous?.sig === sig) continue
          const status = readJson(statusPath)
          if (!status) continue
          const cwd = asString(status.cwd)
          const runId = asString(status.runId) || entry
          const state = asString(status.state) || 'unknown'
          const sessionId = asString(status.sessionId)
          signatures.set(statusPath, { sig, cwd, runId, state, sessionId })
          if (!initialized || !cwd) continue
          onUpdate({ cwd, runId, state, sessionId })
          if (TERMINAL_STATES.has(state)) {
            scheduleRefresh({ cwd, runId, state: 'refresh', sessionId })
          }
        }
      }
      for (const [statusPath, previous] of signatures) {
        if (seen.has(statusPath)) continue
        signatures.delete(statusPath)
        if (initialized && previous.cwd) {
          onUpdate({
            cwd: previous.cwd,
            runId: previous.runId,
            state: 'removed',
            sessionId: previous.sessionId
          })
        }
      }
    } finally {
      scanning = false
      initialized = true
    }
  }

  const timer = setInterval(scan, 1500)
  scan()
  return () => {
    disposed = true
    clearInterval(timer)
    for (const pending of timers) clearTimeout(pending)
    timers.clear()
    for (const watcher of watchers.values()) watcher.close()
    watchers.clear()
  }
}

