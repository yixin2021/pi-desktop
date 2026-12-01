import type { ToolDiff, ToolItem, TurnFile, UiItem } from '../../../shared/protocol'

/** 会话里一个产物文件：跨轮次合并后的最终结果 */
export interface SessionArtifact {
  path: string
  additions: number
  deletions: number
  /** 只要有一次是新增，就按新增算 */
  status: 'added' | 'modified'
  /** 最近一次的完整 patch，用于展开看 diff */
  patch: string
  /** 最近一次变动的轮次（0 表示无法归属到某一轮） */
  lastTurn: number
}

interface Change {
  path: string
  additions: number
  deletions: number
  status: 'added' | 'modified'
  patch: string
}

function toChange(file: TurnFile | ToolDiff): Change | null {
  if (!file.path) return null
  return {
    path: file.path,
    additions: file.additions,
    deletions: file.deletions,
    status: file.status === 'added' ? 'added' : 'modified',
    patch: file.patch ?? ''
  }
}

/**
 * 把一个会话里所有改动聚合成产物列表。
 *
 * 数据有两个来源，同一处改动会在两边都出现：工具调用自身的 diff，
 * 以及该轮结束时汇总的 `files`（就是这些 diff 合并的结果）。
 * 所以按轮次二选一：有轮次汇总就只用汇总，没有才回退到工具 diff
 * —— 后者覆盖中途中断、没来得及生成汇总的那一轮。
 */
export function collectArtifacts(items: UiItem[]): SessionArtifact[] {
  const map = new Map<string, SessionArtifact>()
  let turn = 0
  /** 当前轮里工具产生的改动，等这轮汇总出现后作废 */
  let toolChanges: Change[] = []

  const merge = (change: Change): void => {
    const prev = map.get(change.path)
    if (!prev) {
      map.set(change.path, { ...change, lastTurn: turn })
      return
    }
    prev.additions += change.additions
    prev.deletions += change.deletions
    if (change.status === 'added') prev.status = 'added'
    // 后面的 patch 覆盖前面的，展开时看到的是最终形态
    if (change.patch) prev.patch = change.patch
    prev.lastTurn = Math.max(prev.lastTurn, turn)
  }

  for (const item of items) {
    if (item.kind === 'tool') {
      const tool = item as ToolItem
      const change = tool.diff ? toChange(tool.diff) : null
      if (change) toolChanges.push(change)
      continue
    }
    if (item.kind !== 'turn') continue

    turn += 1
    const summary = (item.files ?? []).map(toChange).filter((change): change is Change => !!change)
    for (const change of summary.length > 0 ? summary : toolChanges) merge(change)
    toolChanges = []
  }

  // 最后一轮还没结束（会话中断），工具改动仍要算进来
  for (const change of toolChanges) merge(change)

  return [...map.values()].sort((a, b) => {
    // 最近改动的排前面，同轮次按路径稳定排序
    if (b.lastTurn !== a.lastTurn) return b.lastTurn - a.lastTurn
    return a.path.localeCompare(b.path)
  })
}
