import { useMemo, useState, type ReactElement } from 'react'
import { useAppStore, useWorkspace } from '../store/app-store'
import { Icon } from './Icon'
import { useSessionSubagentRuns } from './SubagentSummary'
import { formatDuration } from '../lib/duration'
import { formatTokens, subagentTokenCount } from '../lib/format'

function statusLabel(status: string): string {
  if (status === 'ok') return '完成'
  if (status === 'failed') return '失败'
  if (status === 'queued') return '排队中'
  if (status === 'paused') return '已暂停'
  if (status === 'stopped') return '已停止'
  return '进行中'
}

/**
 * 会话内的子代理概览：不离开对话就能看到本次派出了谁、在做什么、结果如何。
 * 没有子代理时不占位；点一条直接跳到子代理面板的对应详情。
 */
export function SubagentStrip(): ReactElement | null {
  const runs = useSessionSubagentRuns()
  const { messages } = useWorkspace()
  const openSubagentRun = useAppStore((state) => state.openSubagentRun)
  const [collapsed, setCollapsed] = useState(false)

  /** 产物里的 task 可能被脱敏，用会话里 subagent 工具参数补回来 */
  const tasksById = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of messages) {
      if (item.kind !== 'tool' || !item.subagentRunId) continue
      const args = item.args as Record<string, unknown> | undefined
      const task = typeof args?.task === 'string' ? args.task : ''
      if (task) map.set(item.subagentRunId, task)
    }
    return map
  }, [messages])

  if (runs.length === 0) return null

  const running = runs.filter(
    (run) =>
      run.status === 'unknown' ||
      run.status === 'running' ||
      run.status === 'queued' ||
      run.status === 'paused'
  ).length
  const failed = runs.filter((run) => run.status === 'failed').length
  const latest = runs[0]

  return (
    <div className={`subagent-strip ${collapsed ? 'is-collapsed' : ''}`}>
      <button
        type="button"
        className="subagent-strip-head"
        onClick={() => setCollapsed((value) => !value)}
      >
        <Icon name={collapsed ? 'chevron-right' : 'chevron-down'} size={10} />
        <Icon name="users" size={12} />
        <span className="subagent-strip-title">子代理</span>
        <span className="subagent-strip-count">{`${runs.length}`}</span>
        {running > 0 ? <span className="subagent-strip-live">{`${running} 进行中`}</span> : null}
        {failed > 0 ? <span className="subagent-strip-bad">{`${failed} 失败`}</span> : null}
        {collapsed ? (
          <span className="subagent-strip-preview">
            {`${latest.agent} · ${statusLabel(latest.status)}`}
          </span>
        ) : null}
      </button>
      {collapsed ? null : (
        <div className="subagent-strip-list">
          {runs.map((run) => {
            const task =
              tasksById.get(run.runId) ||
              (run.task && run.task !== '[prompt redacted]' ? run.task : '')
            return (
              <button
                key={run.runId}
                type="button"
                className="subagent-strip-item"
                onClick={() => openSubagentRun(run.runId)}
                title={task || undefined}
              >
                <span className={`subagent-strip-dot is-${run.status}`} />
                <span className="subagent-strip-agent">{run.agent}</span>
                <span className="subagent-strip-task">
                  {task ? task.replace(/\s+/g, ' ') : '（任务见详情）'}
                </span>
                <span className="subagent-strip-meta">
                  {statusLabel(run.status)}
                  {run.durationMs ? ` · ${formatDuration(run.durationMs)}` : ''}
                  {subagentTokenCount(run) !== null
                    ? ` · ${formatTokens(subagentTokenCount(run) ?? 0)} tok`
                    : ''}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
