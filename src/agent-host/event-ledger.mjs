import { randomUUID } from 'node:crypto'
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

export const EVENT_LEDGER_VERSION = 1

const SECRET_KEY = /(?:api[-_]?key|access[-_]?token|refresh[-_]?token|secret|password|passwd|authorization|cookie|credential|private[-_]?key)/i
const MAX_STRING = 2000
const MAX_ARRAY = 50
const MAX_DEPTH = 6

/** 审批参数可能带密钥；账本只保留排查所需的脱敏副本。 */
export function redactForLedger(value, depth = 0, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'string') {
      return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value
    }
    return value
  }
  if (depth >= MAX_DEPTH) return '[depth-limit]'
  if (seen.has(value)) return '[circular]'
  seen.add(value)
  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ARRAY).map((item) => redactForLedger(item, depth + 1, seen))
    if (value.length > MAX_ARRAY) items.push(`[${value.length - MAX_ARRAY} more items]`)
    return items
  }
  const result = {}
  for (const [key, item] of Object.entries(value)) {
    const secret =
      SECRET_KEY.test(key) ||
      /^token$/i.test(key) ||
      /(?:^|[_-])token(?:$|[_-])/i.test(key)
    result[key] = secret ? '[redacted]' : redactForLedger(item, depth + 1, seen)
  }
  return result
}

export function ledgerFileFor(agentDir, sessionFile) {
  if (!agentDir || !sessionFile) return null
  const name = basename(String(sessionFile), '.jsonl')
  if (!name) return null
  return join(agentDir, 'desktop-events', `${name}.jsonl`)
}

function parseLine(line) {
  try {
    const value = JSON.parse(line)
    return value && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}

/** 读取账本；损坏或半行记录直接跳过，不影响后续事件。 */
export function readLedger(file) {
  if (!file || !existsSync(file)) return []
  try {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/)
    const events = []
    for (const line of lines) {
      if (!line.trim()) continue
      const event = parseLine(line)
      if (event) events.push(event)
    }
    return events
  } catch {
    return []
  }
}

export function latestLedgerSeq(file) {
  const events = readLedger(file)
  let seq = 0
  for (const event of events) {
    if (typeof event.seq === 'number' && event.seq > seq) seq = event.seq
  }
  return seq
}

/** 轻量内存索引：按类型和 requestId 建表，避免每次审批都全量扫描。 */
export function buildLedgerIndex(events) {
  const byType = new Map()
  const byRequestId = new Map()
  let lastSeq = 0
  for (const event of events) {
    if (typeof event.seq === 'number' && event.seq > lastSeq) lastSeq = event.seq
    const type = String(event.type ?? '')
    if (!byType.has(type)) byType.set(type, [])
    byType.get(type).push(event)
    const requestId = event.data?.requestId
    if (typeof requestId === 'string') {
      if (!byRequestId.has(requestId)) byRequestId.set(requestId, [])
      byRequestId.get(requestId).push(event)
    }
  }
  return { byType, byRequestId, lastSeq }
}

/**
 * 每个会话一个 JSONL 账本，追加写、0600。
 * 不引入 SQLite：桌面端单进程追加，读取时按需扫描即可。
 */
export function openEventLedger({ agentDir, sessionFile, sessionId, clock = Date.now }) {
  const file = ledgerFileFor(agentDir, sessionFile)
  if (!file) return null
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  try {
    chmodSync(file, 0o600)
  } catch {
    // 新文件由 appendFileSync 的 mode 创建
  }
  const index = buildLedgerIndex(readLedger(file))
  let seq = index.lastSeq

  const indexEvent = (event) => {
    const type = String(event.type)
    if (!index.byType.has(type)) index.byType.set(type, [])
    index.byType.get(type).push(event)
    const requestId = event.data?.requestId
    if (typeof requestId === 'string') {
      if (!index.byRequestId.has(requestId)) index.byRequestId.set(requestId, [])
      index.byRequestId.get(requestId).push(event)
    }
    if (event.seq > index.lastSeq) index.lastSeq = event.seq
  }

  const append = (type, data = {}, extra = {}) => {
    seq += 1
    const event = {
      version: EVENT_LEDGER_VERSION,
      id: randomUUID(),
      seq,
      sessionId,
      sessionFile,
      type: String(type),
      at: clock(),
      data: redactForLedger(data),
      ...extra
    }
    try {
      appendFileSync(file, `${JSON.stringify(event)}\n`, { encoding: 'utf8', mode: 0o600 })
      indexEvent(event)
      return event
    } catch {
      seq -= 1
      return null
    }
  }

  const pendingApprovals = () => {
    const pending = []
    for (const events of index.byRequestId.values()) {
      const requested = events.find((event) => event.type === 'approval.requested')
      if (!requested) continue
      const closed = events.some(
        (event) => event.type === 'approval.resolved' || event.type === 'approval.expired'
      )
      if (!closed) pending.push(requested)
    }
    return pending.sort((left, right) => left.seq - right.seq)
  }

  const expirePendingApprovals = (reason = 'host restarted') => {
    const expired = []
    for (const request of pendingApprovals()) {
      const event = append('approval.expired', {
        requestId: request.data?.requestId,
        toolCallId: request.data?.toolCallId,
        toolName: request.data?.toolName,
        reason
      })
      if (event) expired.push(event)
    }
    return expired
  }

  return {
    file,
    sessionId,
    sessionFile,
    append,
    read: () => readLedger(file),
    pendingApprovals,
    expirePendingApprovals,
    latestSeq: () => seq
  }
}
