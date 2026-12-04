import type { ReactElement } from 'react'
import { useAppStore, useWorkspace } from '../store/app-store'
import { ApprovalCard } from './ApprovalCard'
import { Icon } from './Icon'

/**
 * 审批不属于对话视图：切到轨迹 / 子代理 / 产物时也要能处理。
 * 这里固定在主区域右下角，避免用户为了点一次允许还得先切回对话。
 */
export function ApprovalDock(): ReactElement | null {
  const { approvals } = useWorkspace()
  const setMainView = useAppStore((state) => state.setMainView)

  if (approvals.length === 0) return null

  return (
    <div className="approval-dock" role="region" aria-label="待审批操作">
      <div className="approval-dock-head">
        <span>
          <Icon name="shield-check" size={14} />
          {approvals.length} 个操作等待确认
        </span>
        <button type="button" onClick={() => setMainView('chat')}>
          回到对话
        </button>
      </div>
      <div className="approval-dock-body">
        {approvals.map((request) => (
          <ApprovalCard key={request.requestId} request={request} compact />
        ))}
      </div>
    </div>
  )
}
