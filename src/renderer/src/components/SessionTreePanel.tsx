import { useMemo, type ReactElement } from 'react'
import { useAppStore, useWorkspace } from '../store/app-store'
import type { SessionTreeEntryInfo } from '../../../shared/protocol'
import { Icon } from './Icon'

const KIND_LABEL: Record<SessionTreeEntryInfo['kind'], string> = {
  user: '你',
  assistant: '助手',
  tool: '工具',
  compaction: '压缩',
  branch_summary: '分支摘要',
  custom: '扩展',
  custom_message: '扩展消息',
  label: '标签',
  session_info: '会话',
  model_change: '模型',
  thinking_level_change: '思考',
  usage: '用量',
  context_edit: '上下文',
  other: '记录'
}

function flatten(
  nodes: SessionTreeEntryInfo[],
  depth = 0,
  out: Array<{ node: SessionTreeEntryInfo; depth: number }> = []
): Array<{ node: SessionTreeEntryInfo; depth: number }> {
  for (const node of nodes) {
    out.push({ node, depth })
    flatten(node.children, depth + 1, out)
  }
  return out
}

export function SessionTreePanel(): ReactElement {
  const { session, streaming } = useWorkspace()
  const entries = useAppStore((state) => state.sessionTree)
  const loading = useAppStore((state) => state.sessionTreeLoading)
  const load = useAppStore((state) => state.loadSessionTree)
  const navigate = useAppStore((state) => state.navigateTree)
  const rows = useMemo(() => flatten(entries), [entries])

  return (
    <section className="panel-view session-tree-view">
      <header className="panel-head">
        <div>
          <div className="panel-title">会话树</div>
          <div className="panel-sub">
            回到任意一条消息继续；切换分支前后可以生成摘要，旧分支不会被删除。
          </div>
        </div>
        <button className="settings-ghost" type="button" onClick={load} disabled={loading}>
          <Icon name="refresh" size={13} />
          刷新
        </button>
      </header>

      {!session ? (
        <div className="panel-empty">先打开一个会话。</div>
      ) : loading && rows.length === 0 ? (
        <div className="panel-empty">正在读取会话树…</div>
      ) : rows.length === 0 ? (
        <div className="panel-empty">这个会话还没有可导航的节点。</div>
      ) : (
        <div className="session-tree-list">
          {rows.map(({ node, depth }) => (
            <div
              key={node.id}
              className={`session-tree-row ${node.active ? 'is-active' : ''} ${node.current ? 'is-current' : ''}`}
              style={{ paddingLeft: `${12 + depth * 18}px` }}
            >
              <span className="session-tree-branch" aria-hidden="true">
                {depth > 0 ? '└' : '•'}
              </span>
              <span className={`session-tree-kind kind-${node.kind}`}>{KIND_LABEL[node.kind]}</span>
              <span className="session-tree-text" title={node.label || node.text || node.id}>
                {node.label ? <strong>{node.label}</strong> : null}
                {node.label && node.text ? ' · ' : null}
                {node.text || node.id}
              </span>
              {node.current ? <span className="session-tree-current">当前位置</span> : null}
              {!node.current ? (
                <span className="session-tree-actions">
                  <button
                    type="button"
                    title="切换到这个节点；旧分支保留，并生成摘要"
                    disabled={streaming}
                    onClick={() => navigate(node.id, true)}
                  >
                    带摘要跳转
                  </button>
                  <button
                    type="button"
                    title="切换到这个节点；不生成摘要"
                    disabled={streaming}
                    onClick={() => navigate(node.id, false)}
                  >
                    跳转
                  </button>
                </span>
              ) : null}
            </div>
          ))}
        </div>
      )}
      {streaming ? <div className="panel-hint">当前正在运行，等这一轮结束再切换分支。</div> : null}
    </section>
  )
}
