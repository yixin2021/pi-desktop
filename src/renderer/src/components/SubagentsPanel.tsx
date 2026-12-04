import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { SubagentRun, SubagentRunDetail } from '../../../shared/protocol'
import { useAppStore, useWorkspace } from '../store/app-store'
import { Icon } from './Icon'
import { formatDuration } from '../lib/duration'
import { dateLocale, formatTokens } from '../lib/format'

function statusOf(run: SubagentRun): { label: string; tone: string } {
  if (run.status === 'ok') return { label: '完成', tone: 'ok' }
  if (run.status === 'failed') return { label: '失败', tone: 'bad' }
  return { label: '未知', tone: 'muted' }
}

function RunDetail({ detail, loading }: { detail: SubagentRunDetail | null; loading: boolean }): ReactElement {
  const [tab, setTab] = useState<'output' | 'transcript' | 'input'>('output')
  const locale = useAppStore((state) => state.locale)
  if (loading) {
    return (
      <div className="subagent-detail-empty">
        <span className="spinner" />
        读取中…
      </div>
    )
  }
  if (!detail) {
    return (
      <div className="subagent-detail-empty">
        <Icon name="alert" size={16} />
        产物已被清理或不可读取
      </div>
    )
  }
  return (
    <div className="subagent-detail">
      <div className="subagent-tabs">
        <button type="button" className={tab === 'output' ? 'is-active' : ''} onClick={() => setTab('output')}>
          结果
        </button>
        <button
          type="button"
          className={tab === 'transcript' ? 'is-active' : ''}
          onClick={() => setTab('transcript')}
        >
          执行记录
        </button>
        <button type="button" className={tab === 'input' ? 'is-active' : ''} onClick={() => setTab('input')}>
          输入
        </button>
      </div>
      {tab === 'output' ? (
        <pre className="subagent-pre">{detail.output.trim() || '（没有输出）'}</pre>
      ) : tab === 'input' ? (
        <pre className="subagent-pre">{detail.input.trim() || '（没有输入记录）'}</pre>
      ) : (
        <div className="subagent-transcript">
          {detail.transcript.length === 0 ? (
            <p className="subagent-detail-empty">没有执行记录</p>
          ) : (
            detail.transcript.map((item, index) => (
              <div className={`subagent-line is-${item.role}`} key={`${item.at}-${index}`}>
                <div className="subagent-line-head">
                  <span className="subagent-line-role">{item.role}</span>
                  {item.at > 0 ? (
                    <span className="subagent-line-time">
                      {new Date(item.at).toLocaleTimeString(dateLocale(locale))}
                    </span>
                  ) : null}
                </div>
                {item.text ? <pre className="subagent-pre is-inline">{item.text}</pre> : null}
                {item.toolCalls?.map((call, callIndex) => (
                  <div className="subagent-toolcall" key={callIndex}>
                    <span className="subagent-toolcall-name">{call.name}</span>
                    <pre className="subagent-pre is-inline">{call.args}</pre>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export function SubagentsPanel(): ReactElement {
  const { session, sessionLoading, streaming, messages } = useWorkspace()
  const setMainView = useAppStore((state) => state.setMainView)
  const locale = useAppStore((state) => state.locale)
  const focusRunId = useAppStore((state) => state.subagentFocusRunId)
  const [runs, setRuns] = useState<SubagentRun[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<SubagentRun | null>(null)
  const [detail, setDetail] = useState<SubagentRunDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const wasStreaming = useRef(streaming)

  const sessionFile = session?.file ?? null
  const sessionId = session?.id ?? null

  useEffect(() => {
    let cancelled = false
    if (!sessionFile || !sessionId) {
      setRuns([])
      setLoading(false)
      return
    }
    setLoading(true)
    void window.pi
      .listSubagentRuns({ workspace: session?.cwd ?? '', sessionFile, sessionId })
      .then((list) => {
        if (cancelled) return
        setRuns(list)
        setSelected((current) => {
          if (focusRunId) {
            const target = list.find((item) => item.runId === focusRunId)
            if (target) return target
          }
          if (current) {
            const same = list.find((item) => item.runId === current.runId)
            if (same) return same
          }
          return list[0] ?? null
        })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [sessionFile, sessionId, session?.cwd, focusRunId, reloadToken])

  // 运行中子代理产物会陆续落盘：面板打开时定时重扫，跑完后再补一次
  useEffect(() => {
    if (!sessionFile || !sessionId || !streaming) return
    const timer = setInterval(() => setReloadToken((value) => value + 1), 2500)
    return () => clearInterval(timer)
  }, [sessionFile, sessionId, streaming])

  // 运行结束瞬间再补扫一次，避免最后一批产物刚好落在停止轮询之后
  useEffect(() => {
    if (wasStreaming.current && !streaming) setReloadToken((value) => value + 1)
    wasStreaming.current = streaming
  }, [streaming])

  useEffect(() => {
    let cancelled = false
    if (!selected || !sessionFile || !sessionId) {
      setDetail(null)
      return
    }
    setDetailLoading(true)
    void window.pi
      .readSubagentRun({
        workspace: session?.cwd ?? '',
        sessionFile,
        sessionId,
        runId: selected.runId,
        agent: selected.agent
      })
      .then((result) => {
        if (!cancelled) setDetail(result)
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selected, sessionFile, sessionId, session?.cwd, reloadToken])

  const totals = useMemo(
    () => ({
      ok: runs.filter((item) => item.status === 'ok').length,
      failed: runs.filter((item) => item.status === 'failed').length,
      tokens: runs.reduce((sum, item) => sum + (item.usage?.input ?? 0) + (item.usage?.output ?? 0), 0),
      cost: runs.reduce((sum, item) => sum + (item.usage?.cost ?? 0), 0)
    }),
    [runs]
  )

  /** 产物里的任务字段可能被脱敏成 [prompt redacted]，用会话里 subagent 工具参数补回来 */
  const taskByRun = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of messages) {
      if (item.kind !== 'tool' || !item.subagentRunId) continue
      const args = item.args as Record<string, unknown> | undefined
      const task = typeof args?.task === 'string' ? args.task : ''
      if (task) map.set(item.subagentRunId, task)
    }
    return map
  }, [messages])

  if (sessionLoading || loading) {
    return (
      <div className="trace-empty">
        <span className="spinner" />
        加载中…
      </div>
    )
  }

  if (runs.length === 0) {
    return (
      <div className="trace-empty">
        <Icon name="users" size={20} />
        <p>{streaming ? '子代理正在启动，产物落盘后会出现在这里' : '这个会话还没有派出子代理'}</p>
        <button type="button" className="trace-back" onClick={() => setMainView('chat')}>
          回到对话
        </button>
      </div>
    )
  }

  return (
    <div className="subagents-panel">
      <div className="trace-head">
        <div className="trace-title">
          子代理
          <span className="trace-sub">
            {`${runs.length} 次 · ${totals.ok} 完成${totals.failed > 0 ? ` · ${totals.failed} 失败` : ''}`}
          </span>
        </div>
        <button type="button" className="trace-back" onClick={() => setMainView('chat')}>
          <Icon name="chevron-left" size={12} />
          回到对话
        </button>
      </div>
      <div className="subagents-body">
        <div className="subagent-list">
          {runs.map((run) => {
            const status = statusOf(run)
            return (
              <button
                key={run.runId}
                type="button"
                className={`subagent-card ${selected?.runId === run.runId ? 'is-selected' : ''}`}
                onClick={() => setSelected(run)}
              >
                <div className="subagent-card-head">
                  <span className="subagent-agent">
                    <Icon name="users" size={11} />
                    {run.agent}
                  </span>
                  <span className={`subagent-status is-${status.tone}`}>{status.label}</span>
                  <span className="subagent-card-time">{formatDuration(run.durationMs)}</span>
                </div>
                <p className="subagent-task">
                  {taskByRun.get(run.runId) || (run.task !== '[prompt redacted]' ? run.task : '') || '（没有记录任务）'}
                </p>
                <div className="subagent-card-meta">
                  {run.usage ? <span>{`${formatTokens(run.usage.input + run.usage.output)} tok`}</span> : null}
                  {run.changedFiles.length > 0 ? <span>{`${run.changedFiles.length} 文件`}</span> : null}
                  {run.commandsRun.length > 0 ? <span>{`${run.commandsRun.length} 命令`}</span> : null}
                  {run.model ? <span className="subagent-model">{run.model}</span> : null}
                </div>
              </button>
            )
          })}
        </div>
        <div className="subagent-main">
          {selected ? (
            <>
              <div className="subagent-summary">
                <div className="subagent-summary-head">
                  <span className="subagent-summary-agent">{selected.agent}</span>
                  <span className={`subagent-status is-${statusOf(selected).tone}`}>
                    {statusOf(selected).label}
                  </span>
                  {selected.exitCode !== null ? (
                    <span className="subagent-summary-code">{`exit ${selected.exitCode}`}</span>
                  ) : null}
                  <span className="subagent-summary-time">
                    {selected.startedAt > 0
                      ? new Date(selected.startedAt).toLocaleString(dateLocale(locale))
                      : '—'}
                  </span>
                </div>
                {(() => {
                  const task = taskByRun.get(selected.runId) || (selected.task !== '[prompt redacted]' ? selected.task : '')
                  if (!task) return null
                  return (
                    <div className="subagent-facts">
                      <span className="subagent-facts-label">任务</span>
                      <p className="subagent-note">{task}</p>
                    </div>
                  )
                })()}
                {selected.changedFiles.length > 0 ? (
                  <div className="subagent-facts">
                    <span className="subagent-facts-label">改动文件</span>
                    <div className="subagent-files">
                      {selected.changedFiles.map((file) => (
                        <span className="subagent-file" key={file} title={file}>
                          {file}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
                {selected.commandsRun.length > 0 ? (
                  <div className="subagent-facts">
                    <span className="subagent-facts-label">执行命令</span>
                    <div className="subagent-commands">
                      {selected.commandsRun.map((item, index) => (
                        <div className="subagent-command" key={index}>
                          <code>{item.command}</code>
                          {item.summary ? <span>{item.summary}</span> : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                {selected.residualRisks.length > 0 ? (
                  <div className="subagent-facts">
                    <span className="subagent-facts-label">剩余风险</span>
                    <ul className="subagent-notes">
                      {selected.residualRisks.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {selected.reviewFindings.length > 0 ? (
                  <div className="subagent-facts">
                    <span className="subagent-facts-label">评审结论</span>
                    <ul className="subagent-notes">
                      {selected.reviewFindings.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {selected.diffSummary ? (
                  <div className="subagent-facts">
                    <span className="subagent-facts-label">改动摘要</span>
                    <p className="subagent-note">{selected.diffSummary}</p>
                  </div>
                ) : null}
                {selected.manualNotes ? (
                  <div className="subagent-facts">
                    <span className="subagent-facts-label">补充说明</span>
                    <p className="subagent-note">{selected.manualNotes}</p>
                  </div>
                ) : null}
              </div>
              <RunDetail detail={detail} loading={detailLoading} />
            </>
          ) : (
            <div className="subagent-detail-empty">选择左侧一次运行查看详情</div>
          )}
        </div>
      </div>
    </div>
  )
}
