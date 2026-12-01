import { useEffect, useMemo, useState, type ReactElement } from 'react'
import type { ToolItem, ToolTraceEvent } from '../../../shared/protocol'
import { useAppStore } from '../store/app-store'
import { DiffView } from './DiffView'
import { Icon } from './Icon'
import { formatDuration } from '../lib/duration'

const PHASE_LABEL: Record<ToolTraceEvent['phase'], string> = {
  start: '发起调用',
  update: '接收输出',
  approval: '等待授权',
  decision: '授权结果',
  end: '执行结束'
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
            <span className="tool-trace-dot" aria-hidden="true" />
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
  const [expanded, setExpanded] = useState(() => useAppStore.getState().devExpandTools || false)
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
  const isBash = item.toolName === 'bash'

  return (
    <div className={`tool-card is-${status}`}>
      <button className="tool-row" type="button" onClick={() => setExpanded(!expanded)}>
        <span className="tool-icon">
          <Icon name={iconFor(item.toolName)} size={15} />
        </span>
        <span className="tool-name">{item.toolName}</span>
        <span className="tool-dot" />
        <span className="tool-summary">{summary}</span>
        <span className="tool-meta">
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
      {expanded ? (
        <div className="tool-details">
          {/* bash 只有「发起 → 结束」两个点，没有流式输出，画轨迹反而占地方 */}
          {item.trace && item.trace.length > 1 && !isBash ? (
            <div className="tool-section">
              <span className="tool-section-label">调用轨迹</span>
              <TraceTimeline
                trace={item.trace}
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
              <pre className="tool-pre">
                <code>{output.length > 12_000 ? `${output.slice(0, 12_000)}\n…` : output}</code>
              </pre>
            ) : (
              <div className="tool-empty">{status === 'running' ? '执行中…' : '没有输出'}</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
