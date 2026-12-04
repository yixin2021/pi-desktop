import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { ToolItem, ToolTraceEvent } from '../../../shared/protocol'
import { useAppStore } from '../store/app-store'
import { DiffView } from './DiffView'
import { Icon } from './Icon'
import { SubagentRunSummary, useSubagentRun } from './SubagentSummary'
import { formatDuration } from '../lib/duration'

const PHASE_LABEL: Record<ToolTraceEvent['phase'], string> = {
  start: '发起调用',
  update: '接收输出',
  approval: '等待授权',
  decision: '授权结果',
  end: '执行结束'
}

const PHASE_ICON: Record<ToolTraceEvent['phase'], string> = {
  start: 'terminal',
  update: 'arrow-down',
  approval: 'shield-check',
  decision: 'shield-check',
  end: 'check'
}

function formatBytes(value: number): string {
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

/** 调用轨迹：按时间顺序还原这次工具调用都发生了什么 */
function TraceTimeline({
  trace,
  startedAt,
  running,
  now
}: {
  trace: ToolTraceEvent[]
  startedAt: number
  running: boolean
  now: number
}): ReactElement {
  const lastIndex = trace.length - 1
  return (
    <ol className="tool-trace">
      {trace.map((event, index) => {
        // 还在跑的话，最后一条用实时时间，让「进行中」看得出在走
        const offset = running && index === lastIndex ? Math.max(0, now - startedAt) : event.offsetMs
        return (
          <li key={`${event.phase}-${event.at}-${index}`} className={`tool-trace-item is-${event.phase}`}>
            <span className="tool-trace-dot" aria-hidden="true">
              <Icon name={PHASE_ICON[event.phase]} size={8} />
            </span>
            <span className="tool-trace-phase">{PHASE_LABEL[event.phase]}</span>
            {event.detail ? <span className="tool-trace-detail">{event.detail}</span> : null}
            {event.bytes !== undefined ? (
              <span className="tool-trace-bytes">{formatBytes(event.bytes)}</span>
            ) : null}
            <span className="tool-trace-time">+{formatDuration(offset)}</span>
          </li>
        )
      })}
    </ol>
  )
}

function iconFor(toolName: string): string {
  const name = toolName.toLowerCase()
  if (name.includes('bash') || name.includes('shell') || name.includes('terminal')) return 'terminal'
  if (name.includes('edit') || name.includes('write')) return 'file'
  if (name.includes('read') || name.includes('grep') || name.includes('find') || name.includes('search')) return 'search'
  if (name.includes('web') || name.includes('fetch')) return 'external'
  if (name.includes('memory')) return 'sparkle'
  return 'cpu'
}

function summaryOf(item: ToolItem, cwd: string | null): string {
  const args = item.args as Record<string, unknown> | undefined
  if (!args || typeof args !== 'object') return ''
  const value =
    args.command ?? args.path ?? args.file_path ?? args.pattern ?? args.query ?? args.url ?? args.name
  if (typeof value === 'string') {
    let display = value
    if (cwd && display.startsWith(cwd)) display = display.slice(cwd.length).replace(/^[/\\]/, '')
    return display.replace(/\s+/g, ' ').slice(0, 140)
  }
  const keys = Object.keys(args)
  return keys.length ? keys.map((key) => `${key}=${String(args[key]).slice(0, 40)}`).join(' ') : ''
}

function duration(item: ToolItem, now: number): string {
  if (item.durationMs != null) return formatDuration(item.durationMs)
  // 运行中的工具也实时计时，而不是等结束后才有数字
  if (item.status === 'running') return formatDuration(Math.max(0, now - item.startedAt))
  return ''
}

export function ToolCard({ item }: { item: ToolItem }): ReactElement {
  const workspace = useAppStore((state) => state.active)
  const openSubagentRun = useAppStore((state) => state.openSubagentRun)
  const [expanded, setExpanded] = useState(false)
  // 运行中的工具、以及展开查看轨迹时，每 500ms 刷新一次时间
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (item.status !== 'running' && !expanded) return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [item.status, expanded])
  const summary = useMemo(() => summaryOf(item, workspace), [item.args, workspace])
  const output = (item.output ?? '').trim()
  const status = item.status === 'running' ? 'running' : item.isError ? 'error' : 'done'
  const isSubagent = !!item.subagentRunId || !!item.subagentAgent
  const run = useSubagentRun(item.subagentRunId, item.subagentAgent)
  const liveOutputRef = useRef<HTMLPreElement | null>(null)
  const lastLine = useMemo(() => {
    const lines = output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    return lines[lines.length - 1] ?? (status === 'running' ? '执行中…' : '执行完成')
  }, [output, status])

  useEffect(() => {
    const el = liveOutputRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [item.output])

  const agentLabel = item.subagentAgent || run?.agent || item.toolName
  const trace = item.trace ?? []
  const showTrace = !isSubagent && trace.length > 0
  const subagentTask = useMemo(() => {
    const args = item.args as Record<string, unknown> | undefined
    if (args && typeof args.task === 'string' && args.task.trim()) {
      return args.task.replace(/\s+/g, ' ').slice(0, 160)
    }
    return run?.task && run.task !== '[prompt redacted]' ? run.task : ''
  }, [item.args, run?.task])

  return (
    <div className={`tool-card is-${status} ${isSubagent ? 'is-subagent' : ''}`}>
      <button className="tool-row" type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <span className="tool-icon">
          <Icon name={isSubagent ? 'users' : iconFor(item.toolName)} size={15} />
        </span>
        <span className="tool-name">{isSubagent ? agentLabel : item.toolName}</span>
        <span className="tool-dot" />
        <span className="tool-summary">
          {status === 'done' && !isSubagent ? lastLine : isSubagent ? subagentTask || summary : summary}
        </span>
        <span className="tool-meta">
          {isSubagent && run ? (
            <span className={`tool-agent-status is-${run.status}`}>
              {run.status === 'ok' ? '完成' : run.status === 'failed' ? '失败' : '未知'}
            </span>
          ) : null}
          {item.diff ? (
            <span className="tool-diffstat">
              <span className="diff-add">+{item.diff.additions}</span>
              <span className="diff-del">−{item.diff.deletions}</span>
            </span>
          ) : null}
          {status === 'running' ? <span className="spinner" /> : null}
          {status === 'error' ? <Icon name="x" size={12} /> : null}
          <span className="tool-duration">{duration(item, now)}</span>
          <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={12} />
        </span>
      </button>
      <div className="tool-details" hidden={!expanded}>
          {isSubagent ? (
            <div className="tool-section">
              <SubagentRunSummary
                run={run}
                agentLabel={agentLabel}
                onOpen={() => item.subagentRunId && openSubagentRun(item.subagentRunId)}
              />
            </div>
          ) : null}
          {showTrace ? (
            <div className="tool-section">
              <span className="tool-section-label">调用轨迹</span>
              <TraceTimeline
                trace={trace}
                startedAt={item.startedAt}
                running={status === 'running'}
                now={now}
              />
            </div>
          ) : null}
          {item.diff ? <DiffView diff={item.diff} cwd={workspace} /> : null}
          {item.args !== undefined && !item.diff ? (
            <div className="tool-section">
              <span className="tool-section-label">INPUT</span>
              <pre className="tool-pre">
                <code>{JSON.stringify(item.args, null, 2)?.slice(0, 8000)}</code>
              </pre>
            </div>
          ) : null}
          <div className="tool-section">
            <span className="tool-section-label">OUTPUT</span>
            {output ? (
              <pre className="tool-pre" ref={liveOutputRef}>
                <code>{output.length > 12_000 ? `${output.slice(0, 12_000)}\n…` : output}</code>
              </pre>
            ) : (
              <div className="tool-empty">{status === 'running' ? '执行中…' : '没有输出'}</div>
            )}
          </div>
      </div>
    </div>
  )
}
