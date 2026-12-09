import type { ReactElement } from 'react'
import type { PlanStepStatus, TodoStatus } from '../../../shared/protocol'
import { useAppStore, useWorkspace } from '../store/app-store'
import { Icon } from './Icon'

const PLAN_LABELS: Record<PlanStepStatus, string> = {
  pending: '待开始',
  in_progress: '进行中',
  completed: '已完成'
}

const TODO_LABELS: Record<TodoStatus, string> = {
  pending: '待开始',
  in_progress: '进行中',
  completed: '已完成',
  blocked: '受阻',
  cancelled: '已取消'
}

function PlanMark({ status }: { status: PlanStepStatus }): ReactElement {
  if (status === 'completed') return <Icon name="check-circle" size={14} />
  if (status === 'in_progress') return <span className="task-spinner spinner" />
  return <span className="task-dot" />
}

export function TasksPanel(): ReactElement {
  const { plan, todos, planMode, contextCheckpoint, streaming, turns, steps, tokensPerSec } =
    useWorkspace()
  const setMainView = useAppStore((state) => state.setMainView)
  const confirmPlan = useAppStore((state) => state.confirmPlan)
  const setComposerDraft = useAppStore((state) => state.setComposerDraft)

  const planSteps = plan?.plan ?? []
  const completed = planSteps.filter((step) => step.status === 'completed').length
  const progress = planSteps.length > 0 ? Math.round((completed / planSteps.length) * 100) : 0
  const todoItems = todos?.todos ?? []

  return (
    <div className="tasks-panel">
      <div className="trace-head">
        <div className="trace-title">
          任务
          <span className="trace-sub">
            {planSteps.length > 0
              ? `${completed}/${planSteps.length} 计划步骤`
              : todoItems.length > 0
                ? `${todoItems.length} 个待办`
                : '当前会话还没有计划'}
          </span>
        </div>
        <button type="button" className="trace-back" onClick={() => setMainView('chat')}>
          <Icon name="chevron-left" size={12} />
          回到对话
        </button>
      </div>

      {planMode ? (
        <div className="task-plan-mode">
          <Icon name="shield" size={14} />
          <span>Plan 模式只允许只读检查。确认计划后会退出 Plan 模式，并填入继续执行的指令。</span>
          <button
            type="button"
            disabled={streaming}
            title={streaming ? '等待当前回合结束后再确认计划' : '确认计划并开始执行'}
            onClick={() => {
              confirmPlan()
              setMainView('chat')
            }}
          >
            {streaming ? '等待本轮结束' : '确认并继续'}
          </button>
        </div>
      ) : null}

      <div className="tasks-body">
        <section className="task-section task-run">
          <div className="task-section-head">
            <h2>运行</h2>
            <span>{streaming ? '运行中' : '空闲'}</span>
          </div>
          <div className="task-run-meta">
            <span>{`${turns} 轮`}</span>
            <span>{`${steps} 步`}</span>
            {streaming && tokensPerSec > 0 ? <span>{`${tokensPerSec} tok/s`}</span> : null}
          </div>
        </section>

        {planSteps.length === 0 && todoItems.length === 0 ? (
          <div className="trace-empty">
            <Icon name="list" size={20} />
            <p>让模型用 `update_plan` 或 `update_todos` 记录多步任务后，这里会显示真实进度。</p>
          </div>
        ) : null}

        {planSteps.length > 0 ? (
          <section className="task-section">
            <div className="task-section-head">
              <h2>执行计划</h2>
              <span>{`${progress}%`}</span>
            </div>
            <div className="task-progress" aria-hidden="true">
              <span style={{ width: `${progress}%` }} />
            </div>
            {plan?.explanation ? <p className="task-explanation">{plan.explanation}</p> : null}
            <ol className="task-plan-list">
              {planSteps.map((step, index) => (
                <li key={`${index}-${step.step}`} className={`is-${step.status}`}>
                  <PlanMark status={step.status} />
                  <span className="task-plan-text">{step.step}</span>
                  <span className="task-status">{PLAN_LABELS[step.status]}</span>
                </li>
              ))}
            </ol>
            {!planMode && planSteps.length > 0 ? (
              <button
                type="button"
                className="task-continue"
                onClick={() => {
                  setComposerDraft('按当前计划开始执行。')
                  setMainView('chat')
                }}
              >
                让模型按计划继续
              </button>
            ) : null}
          </section>
        ) : null}

        {todoItems.length > 0 ? (
          <section className="task-section">
            <div className="task-section-head">
              <h2>待办</h2>
              <span>
                {`${todoItems.filter((item) => item.status === 'completed').length}/${todoItems.length}`}
              </span>
            </div>
            <ul className="task-todo-list">
              {todoItems.map((item) => (
                <li key={item.id} className={`is-${item.status}`}>
                  <PlanMark
                    status={
                      item.status === 'completed'
                        ? 'completed'
                        : item.status === 'in_progress'
                          ? 'in_progress'
                          : 'pending'
                    }
                  />
                  <span className="task-todo-text">{item.content}</span>
                  <span className="task-status">{TODO_LABELS[item.status]}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {contextCheckpoint ? (
          <section className="task-section task-checkpoint">
            <div className="task-section-head">
              <h2>上下文检查点</h2>
              <span>
                {contextCheckpoint.beforeTokens > 0
                  ? `${contextCheckpoint.beforeTokens} → ${contextCheckpoint.afterTokens} tok`
                  : '压缩后保存'}
              </span>
            </div>
            <p className="task-checkpoint-objective">{contextCheckpoint.objective}</p>
            <div className="task-checkpoint-next">
              <span>下一步</span>
              <p>{contextCheckpoint.nextAction}</p>
            </div>
            <div className="task-checkpoint-grid">
              {contextCheckpoint.completed.length > 0 ? (
                <CheckpointList title="已完成" items={contextCheckpoint.completed} />
              ) : null}
              {contextCheckpoint.pending.length > 0 ? (
                <CheckpointList title="待完成" items={contextCheckpoint.pending} />
              ) : null}
              {contextCheckpoint.blockers.length > 0 ? (
                <CheckpointList title="阻塞" items={contextCheckpoint.blockers} />
              ) : null}
              {contextCheckpoint.constraints.length > 0 ? (
                <CheckpointList title="约束" items={contextCheckpoint.constraints} />
              ) : null}
              {contextCheckpoint.decisions.length > 0 ? (
                <CheckpointList title="已定决策" items={contextCheckpoint.decisions} />
              ) : null}
              {contextCheckpoint.criticalContext && contextCheckpoint.criticalContext.length > 0 ? (
                <CheckpointList title="关键上下文" items={contextCheckpoint.criticalContext} />
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}

function CheckpointList({ title, items }: { title: string; items: string[] }): ReactElement {
  return (
    <div className="task-checkpoint-group">
      <span>{title}</span>
      <ul>
        {items.map((item, index) => (
          <li key={`${index}-${item}`}>{item}</li>
        ))}
      </ul>
    </div>
  )
}
