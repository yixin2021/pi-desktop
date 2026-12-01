import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { TraceEvent, ToolItem } from '../../../shared/protocol'
import { useAppStore, useWorkspace } from '../store/app-store'
import { Icon } from './Icon'
import { formatDuration } from '../lib/duration'
import { formatTokens } from '../lib/format'

/** 轨迹里一条事件归到哪一类，决定颜色和图标 */
const KIND_META: Record<TraceEvent['kind'], { label: string; icon: string; tone: string }> = {
  user: { label: '用户', icon: 'message', tone: 'user' },
  // 「模型」会被设置页的词典条目翻成 Models，这里用「助手」避开，语义也清楚
  assistant: { label: '助手', icon: 'sparkle', tone: 'assistant' },
  thinking: { label: '思考', icon: 'sparkle', tone: 'thinking' },
  tool: { label: '工具', icon: 'terminal', tone: 'tool' },
  context: { label: '上下文', icon: 'database', tone: 'context' },
  notice: { label: '提示', icon: 'alert', tone: 'notice' }
}

function iconOf(event: TraceEvent): string {
  if (event.kind === 'tool') {
    const name = event.label.toLowerCase()
    if (name.includes('bash') || name.includes('shell')) return 'terminal'
    if (name.includes('edit') || name.includes('write')) return 'file'
    if (name.includes('read') || name.includes('grep') || name.includes('find')) return 'search'
    if (name.includes('web') || name.includes('fetch')) return 'external'
  }
  return KIND_META[event.kind].icon
}

/**
 * 顶部的甘特图：每轮一行，横向按该轮内的时间铺开。
 * 全塞成一行的话，几十轮的会话根本看不出节奏。
 */
function Timeline({
  events,
  now,
  selectedId,
  onSelect
}: {
  events: TraceEvent[]
  now: number
  selectedId: string | null
  onSelect: (event: TraceEvent) => void
}): ReactElement {
  const turns = useMemo(() => {
    const map = new Map<number, TraceEvent[]>()
    for (const event of events) {
      const list = map.get(event.turn) ?? []
      list.push(event)
      map.set(event.turn, list)
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0])
  }, [events])

  return (
    <div className="trace-timeline">
      {turns.map(([turn, list]) => {
        // 每轮独立比例尺：轮与轮之间时长差几个数量级，共用比例尺会让短轮缩成一个点
        const start = Math.min(...list.map((item) => item.at))
        const running = list.some((item) => item.running)
        const end = Math.max(
          ...list.map((item) => item.at + (item.durationMs ?? 0)),
          running ? now : 0
        )
        const total = Math.max(1, end - start)
        return (
          <div key={turn} className="trace-lane">
            <span className="trace-lane-label">{`第 ${turn} 轮`}</span>
            <div className="trace-lane-track">
              {list.map((event) => {
                const left = ((event.at - start) / total) * 100
                // 瞬时事件（用户消息、回复）时长为 0，给个最小宽度才看得见
                const width = Math.max(((event.durationMs ?? 0) / total) * 100, 0.8)
                // 贴着右边界的事件把左端往回挪一个条宽，避免整根条被裁到轨道外
                const clampedLeft = Math.min(Math.max(0, left), 100 - width)
                return (
                  <button
                    key={event.id}
                    type="button"
                    className={[
                      'trace-bar',
                      `is-${KIND_META[event.kind].tone}`,
                      event.isError ? 'is-error' : '',
                      selectedId === event.id ? 'is-selected' : ''
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ left: `${clampedLeft}%`, width: `${width}%` }}
                    title={`${event.label}${event.detail ? ` · ${event.detail}` : ''}`}
                    onClick={() => onSelect(event)}
                  />
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** 事件列表：按轮分组，组内显示相对该轮开始的时间 */
function EventList({
  events,
  selectedId,
  onSelect
}: {
  events: TraceEvent[]
  selectedId: string | null
  onSelect: (event: TraceEvent) => void
}): ReactElement {
  // 每一轮的起始时间：该轮第一条事件的时间
  const turnStart = new Map<number, number>()
  for (const event of events) {
    const current = turnStart.get(event.turn)
    if (current === undefined || event.at < current) turnStart.set(event.turn, event.at)
  }
  let lastTurn: number | null = null
  return (
    <ol className="trace-list">
      {events.map((event) => {
        // 跨轮时插入一条分隔，长会话里能分清「第几轮」
        const showTurnHeader = event.turn !== lastTurn && event.turn > 0
        lastTurn = event.turn
        // 偏移只算轮内，避免出现 +58:14 这种跨轮累计
        const offset = event.at - (turnStart.get(event.turn) ?? event.at)
        return (
          <li key={event.id}>
            {showTurnHeader ? (
              <div className="trace-turn-head">{`第 ${event.turn} 轮`}</div>
            ) : null}
            <button
              type="button"
              className={`trace-row ${selectedId === event.id ? 'is-selected' : ''} ${
                event.isError ? 'is-error' : ''
              }`}
              onClick={() => onSelect(event)}
            >
              <span className={`trace-kind is-${KIND_META[event.kind].tone}`}>
                <Icon name={iconOf(event)} size={11} />
                {event.kind === 'tool' ? event.label : KIND_META[event.kind].label}
              </span>
              <span className="trace-row-detail">{event.detail || event.label}</span>
              {/* 用户消息这类瞬时事件没有时长，显示成「—」而不是 0s */}
              <span className="trace-row-time">
                {event.running
                  ? '进行中'
                  : event.durationMs !== undefined
                    ? formatDuration(event.durationMs)
                    : '—'}
              </span>
              <span className="trace-row-offset">+{formatDuration(offset)}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/** 右侧详情：选中的那条事件完整信息 */
function EventDetail({
  event,
  tool,
  onLocate
}: {
  event: TraceEvent
  tool: ToolItem | null
  onLocate: () => void
}): ReactElement {
  return (
    <div className="trace-detail">
      <div className="trace-detail-head">
        <span className={`trace-kind is-${KIND_META[event.kind].tone}`}>
          <Icon name={iconOf(event)} size={11} />
          {KIND_META[event.kind].label}
        </span>
        <span className="trace-detail-status">{event.isError ? '失败' : event.running ? '进行中' : '已完成'}</span>
      </div>
      {event.itemId ? (
        <button className="trace-locate" type="button" onClick={onLocate}>
          <Icon name="message" size={11} />
          在对话中定位
        </button>
      ) : null}
      <div className="trace-detail-rows">
        <span>标签</span>
        <span>{event.label}</span>
        <span>轮次</span>
        <span>{`第 ${event.turn} 轮`}</span>
        <span>开始时间</span>
        <span>{new Date(event.at).toLocaleTimeString('zh-CN')}</span>
        <span>耗时</span>
        <span>
          {event.running
            ? '进行中'
            : event.durationMs !== undefined
              ? formatDuration(event.durationMs)
              : '—'}
        </span>
        {event.tokens ? (
          <>
            <span>输出 token</span>
            <span>{formatTokens(event.tokens)}</span>
          </>
        ) : null}
      </div>
      {event.detail ? (
        <div className="trace-detail-block">
          <span className="trace-detail-label">摘要</span>
          <pre className="trace-pre">{event.detail}</pre>
        </div>
      ) : null}
      {tool ? (
        <>
          <div className="trace-detail-block">
            <span className="trace-detail-label">参数</span>
            <pre className="trace-pre">{JSON.stringify(tool.args, null, 2)?.slice(0, 4000) ?? '—'}</pre>
          </div>
          <div className="trace-detail-block">
            <span className="trace-detail-label">结果</span>
            <pre className="trace-pre">
              {(tool.output ?? '').slice(0, 6000) || (tool.status === 'running' ? '执行中…' : '没有输出')}
            </pre>
          </div>
        </>
      ) : null}
    </div>
  )
}

export function TracePanel(): ReactElement {
  const { trace, messages, sessionLoading } = useWorkspace()
  const setMainView = useAppStore((state) => state.setMainView)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const listRef = useRef<HTMLDivElement | null>(null)

  const running = trace.some((item) => item.running)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [running])

  // 默认选中最后一条，打开就是最近发生的事
  const selected = useMemo(
    () => trace.find((item) => item.id === selectedId) ?? trace[trace.length - 1] ?? null,
    [trace, selectedId]
  )
  const selectedTool = useMemo(() => {
    if (!selected?.toolCallId) return null
    return (
      messages.find(
        (item): item is ToolItem => item.kind === 'tool' && item.toolCallId === selected.toolCallId
      ) ?? null
    )
  }, [messages, selected])

  // 有新事件时滚到底部，跟着执行进度走
  useEffect(() => {
    const el = listRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [trace.length])

  if (sessionLoading) {
    return (
      <div className="trace-empty">
        <span className="spinner" />
        加载中…
      </div>
    )
  }

  if (trace.length === 0) {
    return (
      <div className="trace-empty">
        <Icon name="clock" size={20} />
        <p>这个会话还没有执行记录</p>
        <button type="button" className="trace-back" onClick={() => setMainView('chat')}>
          回到对话
        </button>
      </div>
    )
  }

  const turns = [...new Set(trace.map((item) => item.turn))].filter((turn) => turn > 0)

  /** 回到对话并滚到对应那条消息 */
  const locate = (itemId: string): void => {
    setMainView('chat')
    // 等对话渲染完再滚，否则节点还没挂上
    window.setTimeout(() => {
      const el = document.querySelector(`[data-item-id="${itemId}"]`)
      if (!el) return
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      el.classList.add('is-located')
      window.setTimeout(() => el.classList.remove('is-located'), 1600)
    }, 120)
  }

  return (
    <div className="trace-panel">
      <div className="trace-head">
        <div className="trace-title">
          执行轨迹
          <span className="trace-sub">{`${turns.length} 轮 · ${trace.length} 个事件`}</span>
        </div>
        <button type="button" className="trace-back" onClick={() => setMainView('chat')}>
          <Icon name="chevron-left" size={12} />
          回到对话
        </button>
      </div>
      <Timeline
        events={trace}
        now={now}
        selectedId={selected?.id ?? null}
        onSelect={(item) => setSelectedId(item.id)}
      />
      <div className="trace-body">
        <div className="trace-list-wrap" ref={listRef}>
          <EventList
            events={trace}
            selectedId={selected?.id ?? null}
            onSelect={(item) => setSelectedId(item.id)}
          />
        </div>
        {selected ? (
          <EventDetail event={selected} tool={selectedTool} onLocate={() => selected.itemId && locate(selected.itemId)} />
        ) : null}
      </div>
    </div>
  )
}
