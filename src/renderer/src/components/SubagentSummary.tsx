import { useEffect, useState, type ReactElement } from 'react'
import type { SubagentRun } from '../../../shared/protocol'
import { useAppStore, useWorkspace } from '../store/app-store'
import { Icon } from './Icon'
import { formatTokens, subagentTokenCount } from '../lib/format'

/** 当前会话的全部子代理运行；主进程监听 status.json，变化时只发一次刷新通知。 */
export function useSessionSubagentRuns(): SubagentRun[] {
  const workspace = useAppStore((state) => state.active)
  const { session, subagentRevision } = useWorkspace()
  const [runs, setRuns] = useState<SubagentRun[]>([])
  const sessionFile = session?.file ?? null
  const sessionId = session?.id ?? null

  useEffect(() => {
    if (!sessionFile || !sessionId) {
      setRuns([])
      return
    }
    let cancelled = false
    const load = (): void => {
      void window.pi
        .listSubagentRuns({ workspace: workspace ?? '', sessionFile, sessionId })
        .then((list) => {
          if (!cancelled) setRuns(list)
        })
        .catch(() => undefined)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [workspace, sessionFile, sessionId, subagentRevision])

  return runs
}

/**
 * 子代理产物是异步落盘的：工具调用早就返回了，结果要等子代理真正跑完。
 * 这里按 runId（缺失时退回 agent 名）轮询产物目录，拿到运行摘要。
 */
export function useSubagentRun(runId?: string, agent?: string): SubagentRun | null {
  const workspace = useAppStore((state) => state.active)
  const { session, subagentRevision } = useWorkspace()
  const [run, setRun] = useState<SubagentRun | null>(null)

  useEffect(() => {
    const sessionFile = session?.file ?? null
    const sessionId = session?.id ?? null
    if ((!runId && !agent) || !sessionFile || !sessionId) {
      setRun(null)
      return
    }
    let cancelled = false
    const load = (): void => {
      void window.pi
        .listSubagentRuns({ workspace: workspace ?? '', sessionFile, sessionId })
        .then((list) => {
          if (cancelled) return
          const match =
            (runId && list.find((entry) => entry.runId === runId)) ||
            (agent && list.find((entry) => entry.agent === agent)) ||
            null
          setRun(match)
        })
        .catch(() => undefined)
    }
    load()
    return () => {
      cancelled = true
    }
  }, [runId, agent, workspace, session?.file, session?.id, subagentRevision])

  return run
}

export function SubagentRunSummary({
  run,
  agentLabel,
  onOpen
}: {
  run: SubagentRun | null
  agentLabel: string
  onOpen?: () => void
}): ReactElement {
  return (
    <div className="tool-agent">
      <div className="tool-agent-head">
        <span className="tool-section-label">子代理</span>
        <span className="tool-agent-name">{agentLabel}</span>
        {run ? <span className="tool-agent-model">{run.model ?? ''}</span> : null}
        {run && subagentTokenCount(run) !== null ? (
          <span className="tool-agent-usage">
            {`${formatTokens(subagentTokenCount(run) ?? 0)} tok`}
          </span>
        ) : null}
        {onOpen ? (
          <button type="button" className="tool-agent-open" onClick={onOpen}>
            打开详情
            <Icon name="arrow-right" size={10} />
          </button>
        ) : null}
      </div>
      {!run ? (
        <p className="tool-agent-note is-muted">子代理仍在运行，产物落盘后这里会显示结果。</p>
      ) : null}
      {run?.changedFiles.length ? (
        <div className="tool-agent-block">
          <span className="tool-agent-label">改动文件</span>
          <div className="tool-agent-files">
            {run.changedFiles.map((file) => (
              <span className="tool-agent-file" key={file} title={file}>
                {file}
              </span>
            ))}
          </div>
        </div>
      ) : null}
      {run?.commandsRun.length ? (
        <div className="tool-agent-block">
          <span className="tool-agent-label">执行命令</span>
          {run.commandsRun.map((entry, index) => (
            <div className="tool-agent-command" key={index}>
              <code>{entry.command}</code>
              {entry.summary ? <span>{entry.summary}</span> : null}
            </div>
          ))}
        </div>
      ) : null}
      {run?.diffSummary ? (
        <div className="tool-agent-block">
          <span className="tool-agent-label">改动摘要</span>
          <p className="tool-agent-note">{run.diffSummary}</p>
        </div>
      ) : null}
      {run?.residualRisks.length ? (
        <div className="tool-agent-block">
          <span className="tool-agent-label">剩余风险</span>
          <ul className="tool-agent-notes">
            {run.residualRisks.map((entry, index) => (
              <li key={index}>{entry}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
