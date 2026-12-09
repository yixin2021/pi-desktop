import { randomUUID } from 'node:crypto'

const MAX_ITEMS = 24
const MAX_ITEM_CHARS = 1000
const MAX_OBJECTIVE_CHARS = 4000
const MAX_NEXT_ACTION_CHARS = 2000

function clip(value, maximum) {
  const text = String(value ?? '').trim()
  return text.length > maximum ? `${text.slice(0, maximum - 1)}…` : text
}

function normalizedHeading(line) {
  return line
    .replace(/^#{2,4}\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLocaleLowerCase()
}

function collectSections(summary) {
  const sections = new Map()
  let current = null
  for (const line of String(summary ?? '').split(/\r?\n/)) {
    if (/^#{2,4}\s+/.test(line)) {
      current = normalizedHeading(line)
      if (!sections.has(current)) sections.set(current, [])
      continue
    }
    if (current) sections.get(current).push(line)
  }
  return sections
}

function sectionText(sections, name) {
  return (sections.get(name) ?? []).join('\n').trim()
}

function cleanItem(line) {
  return clip(
    line
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')
      .replace(/^\[[ xX]\]\s*/, '')
      .replace(/^\(none\)$/i, '')
      .trim(),
    MAX_ITEM_CHARS
  )
}

function sectionItems(sections, name) {
  return sectionText(sections, name)
    .split(/\r?\n/)
    .map(cleanItem)
    .filter(Boolean)
    .slice(0, MAX_ITEMS)
}

function firstAction(sections) {
  const items = sectionItems(sections, 'next steps')
  return clip(items[0] ?? '', MAX_NEXT_ACTION_CHARS)
}

/**
 * pi SDK 的压缩摘要本身就是固定 Markdown 结构；直接解析，避免压缩后再多打一次模型。
 * 解析失败时保留可读的 fallback，不让工作状态凭空丢失。
 */
export function parseContextCheckpoint(summary) {
  const sections = collectSections(summary)
  const objective = clip(sectionText(sections, 'goal'), MAX_OBJECTIVE_CHARS)
  const checkpoint = {
    objective:
      objective ||
      clip(String(summary ?? '').replace(/\s+/g, ' '), MAX_OBJECTIVE_CHARS) ||
      '继续当前会话中尚未完成的任务。',
    constraints: sectionItems(sections, 'constraints & preferences'),
    decisions: sectionItems(sections, 'key decisions'),
    completed: sectionItems(sections, 'done'),
    pending: sectionItems(sections, 'in progress'),
    blockers: sectionItems(sections, 'blocked'),
    nextAction:
      firstAction(sections) || '重新读取相关文件并确认当前状态后继续。'
  }
  const criticalContext = sectionItems(sections, 'critical context')
  if (criticalContext.length > 0) checkpoint.criticalContext = criticalContext
  return checkpoint
}

export function createContextCheckpoint({
  summary,
  beforeTokens = 0,
  afterTokens = 0,
  sourceMessageCount = 0,
  compactedMessageCount = 0,
  previous = null,
  strategy = 'model',
  now = Date.now()
}) {
  const structured = /^##\s+Goal\s*$/im.test(String(summary ?? ''))
  return {
    id: randomUUID(),
    previousId: previous?.id,
    strategy: strategy === 'fallback' || !structured ? 'fallback' : 'model',
    beforeTokens: Math.max(0, Math.trunc(beforeTokens)),
    afterTokens: Math.max(0, Math.trunc(afterTokens)),
    sourceMessageCount: Math.max(0, Math.trunc(sourceMessageCount)),
    compactedMessageCount: Math.max(0, Math.trunc(compactedMessageCount)),
    createdAt: now,
    ...parseContextCheckpoint(summary)
  }
}

export function normalizeContextCheckpoint(value) {
  if (!value || typeof value !== 'object') return null
  const objective = clip(value.objective, MAX_OBJECTIVE_CHARS)
  const nextAction = clip(value.nextAction, MAX_NEXT_ACTION_CHARS)
  if (!objective || !nextAction) return null
  const list = (items) =>
    Array.isArray(items)
      ? items
          .filter((item) => typeof item === 'string')
          .map((item) => clip(item, MAX_ITEM_CHARS))
          .filter(Boolean)
          .slice(0, MAX_ITEMS)
      : []
  return {
    id: typeof value.id === 'string' && value.id ? value.id : randomUUID(),
    previousId: typeof value.previousId === 'string' ? value.previousId : undefined,
    strategy: value.strategy === 'fallback' ? 'fallback' : 'model',
    beforeTokens: Math.max(0, Math.trunc(Number(value.beforeTokens) || 0)),
    afterTokens: Math.max(0, Math.trunc(Number(value.afterTokens) || 0)),
    sourceMessageCount: Math.max(0, Math.trunc(Number(value.sourceMessageCount) || 0)),
    compactedMessageCount: Math.max(0, Math.trunc(Number(value.compactedMessageCount) || 0)),
    createdAt: Math.max(0, Math.trunc(Number(value.createdAt) || Date.now())),
    objective,
    constraints: list(value.constraints),
    decisions: list(value.decisions),
    completed: list(value.completed),
    pending: list(value.pending),
    blockers: list(value.blockers),
    nextAction,
    ...(Array.isArray(value.criticalContext)
      ? { criticalContext: list(value.criticalContext) }
      : {})
  }
}
