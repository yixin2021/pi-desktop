import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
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
  if (!dir.startsWith(root)) return null
  return dir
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
  if (!dir || !existsSync(dir)) return []
  const wanted = input.sessionId?.trim()
  const runs: SubagentRun[] = []
  for (const entry of readdirSync(dir)) {
    if (!entry.endsWith('_meta.json')) continue
    const file = join(dir, entry)
    const meta = readJson(file)
    if (!meta) continue
    if (wanted && asString(meta.parentSessionId) !== wanted) continue
    const run = toRun(file)
    if (run) runs.push(run)
  }
  return runs.sort((a, b) => b.startedAt - a.startedAt)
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
  if (!base.startsWith(dir)) return null
  const meta = readJson(`${base}_meta.json`)
  if (!meta) return null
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

