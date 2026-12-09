import { Type } from 'typebox'

export const PLAN_STEP_STATUSES = ['pending', 'in_progress', 'completed']
export const TODO_STATUSES = ['pending', 'in_progress', 'completed', 'blocked', 'cancelled']

const MAX_PLAN_STEPS = 32
const MAX_TODOS = 64
const MAX_TEXT = 1000

function text(value, maximum = MAX_TEXT) {
  return String(value ?? '').trim().slice(0, maximum)
}

function isStatus(value, allowed) {
  return typeof value === 'string' && allowed.includes(value)
}

export function normalizePlan(value) {
  if (!value || typeof value !== 'object') return null
  const steps = Array.isArray(value.plan) ? value.plan.slice(0, MAX_PLAN_STEPS) : []
  const plan = steps
    .map((step) => ({
      step: text(step?.step),
      status: isStatus(step?.status, PLAN_STEP_STATUSES) ? step.status : 'pending'
    }))
    .filter((step) => step.step)
  if (plan.length === 0) return null
  if (plan.filter((step) => step.status === 'in_progress').length > 1) return null
  const explanation = text(value.explanation, 2000)
  return {
    ...(explanation ? { explanation } : {}),
    plan,
    updatedAt: Number.isFinite(value.updatedAt) ? Math.max(0, Math.trunc(value.updatedAt)) : Date.now()
  }
}

export function normalizeTodos(value) {
  if (!value || typeof value !== 'object') return null
  const items = Array.isArray(value.todos) ? value.todos.slice(0, MAX_TODOS) : []
  const seen = new Set()
  const todos = []
  for (const item of items) {
    const id = text(item?.id, 100)
    const content = text(item?.content)
    if (!id || !content || seen.has(id)) continue
    seen.add(id)
    todos.push({
      id,
      content,
      status: isStatus(item?.status, TODO_STATUSES) ? item.status : 'pending',
      ...(typeof item?.planStepId === 'string' && item.planStepId.trim()
        ? { planStepId: text(item.planStepId, 100) }
        : {}),
      ...(Array.isArray(item?.evidence)
        ? {
            evidence: item.evidence
              .filter((entry) => typeof entry === 'string' && /^tool:.+/.test(entry))
              .slice(0, 8)
          }
        : {})
    })
  }
  return {
    todos,
    updatedAt: Number.isFinite(value.updatedAt) ? Math.max(0, Math.trunc(value.updatedAt)) : Date.now()
  }
}

const PlanStepSchema = Type.Object({
  status: Type.Union([
    Type.Literal('pending'),
    Type.Literal('in_progress'),
    Type.Literal('completed')
  ]),
  step: Type.String({ maxLength: MAX_TEXT, minLength: 1 })
})

const TodoSchema = Type.Object({
  content: Type.String({ maxLength: MAX_TEXT, minLength: 1 }),
  id: Type.String({ maxLength: 100, minLength: 1 }),
  planStepId: Type.Optional(Type.String({ maxLength: 100, minLength: 1 })),
  status: Type.Union([
    Type.Literal('pending'),
    Type.Literal('in_progress'),
    Type.Literal('completed'),
    Type.Literal('blocked'),
    Type.Literal('cancelled')
  ])
})

/**
 * 计划与 Todo 只改工作状态，不碰文件系统，因此始终作为轻量工具挂载。
 * 具体持久化和广播由 host 的回调负责。
 */
export function createWorkingStateTools({ onPlan, onTodos }) {
  const updatePlan = {
    name: 'update_plan',
    label: 'update_plan',
    description:
      'Update the current task plan. Keep at most one step in_progress; reflect real progress instead of intentions.',
    promptSnippet: 'Track multi-step work with update_plan',
    promptGuidelines: [
      'Use update_plan for multi-step tasks and keep the plan short.',
      'Mark a step completed only after the work is actually done; keep at most one step in_progress.',
      'Before the final answer, make the plan reflect the final state.'
    ],
    parameters: Type.Object({
      explanation: Type.Optional(Type.String({ maxLength: 2000 })),
      plan: Type.Array(PlanStepSchema, { maxItems: MAX_PLAN_STEPS, minItems: 1 })
    }),
    async execute(_toolCallId, input) {
      const data = normalizePlan({ ...input, updatedAt: Date.now() })
      if (!data) throw new Error('Invalid plan: keep at most one in_progress step')
      await onPlan?.(data)
      return {
        content: [{ type: 'text', text: `Plan updated: ${data.plan.length} steps` }],
        details: data
      }
    }
  }

  const updateTodos = {
    name: 'update_todos',
    label: 'update_todos',
    description:
      'Replace the current todo list. Use stable ids; status is pending, in_progress, completed, blocked, or cancelled.',
    promptSnippet: 'Track concrete task items with update_todos',
    promptGuidelines: [
      'Use update_todos for concrete work items that need explicit tracking.',
      'Mark completed only when the item is actually done.',
      'Keep ids stable across updates so progress is readable.'
    ],
    parameters: Type.Object({
      todos: Type.Array(TodoSchema, { maxItems: MAX_TODOS })
    }),
    async execute(_toolCallId, input) {
      const data = normalizeTodos({ ...input, updatedAt: Date.now() })
      if (!data) throw new Error('Invalid todos')
      await onTodos?.(data)
      return {
        content: [{ type: 'text', text: `Todos updated: ${data.todos.length} items` }],
        details: data
      }
    }
  }

  return [updatePlan, updateTodos]
}
