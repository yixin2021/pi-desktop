import assert from 'node:assert/strict'
import test from 'node:test'
import { AUTO_ALLOW } from '../src/agent-host/policy.mjs'
import {
  createWorkingStateTools,
  normalizePlan,
  normalizeTodos
} from '../src/agent-host/working-state.mjs'

test('plan normalization keeps at most one in-progress step', () => {
  const valid = normalizePlan({
    explanation: 'ship it',
    plan: [
      { step: 'inspect', status: 'completed' },
      { step: 'implement', status: 'in_progress' },
      { step: 'verify', status: 'pending' }
    ],
    updatedAt: 10
  })
  assert.equal(valid.plan.length, 3)
  assert.equal(valid.updatedAt, 10)
  assert.equal(normalizePlan({ plan: [{ step: 'a', status: 'in_progress' }, { step: 'b', status: 'in_progress' }] }), null)
  assert.equal(normalizePlan({ plan: [{ step: '  ', status: 'pending' }] }), null)
  assert.equal(normalizePlan(null), null)
})

test('todo normalization drops duplicate ids and invalid statuses', () => {
  const todos = normalizeTodos({
    todos: [
      { id: 'a', content: 'first', status: 'in_progress' },
      { id: 'a', content: 'duplicate', status: 'completed' },
      { id: 'b', content: 'second', status: 'not-a-status', evidence: ['tool:1', 'bad'] }
    ],
    updatedAt: 20
  })
  assert.equal(todos.todos.length, 2)
  assert.equal(todos.todos[0].id, 'a')
  assert.equal(todos.todos[1].status, 'pending')
  assert.deepEqual(todos.todos[1].evidence, ['tool:1'])
  assert.equal(todos.updatedAt, 20)
})

test('working state tools persist through callbacks and are auto-allowed', async () => {
  assert.equal(AUTO_ALLOW.has('update_plan'), true)
  assert.equal(AUTO_ALLOW.has('update_todos'), true)
  let plan = null
  let todos = null
  const [updatePlan, updateTodos] = createWorkingStateTools({
    onPlan: (value) => {
      plan = value
    },
    onTodos: (value) => {
      todos = value
    }
  })

  const planResult = await updatePlan.execute('call-1', {
    plan: [{ step: 'do it', status: 'in_progress' }]
  })
  assert.equal(plan.plan[0].step, 'do it')
  assert.equal(planResult.details.plan.length, 1)

  const todoResult = await updateTodos.execute('call-2', {
    todos: [{ id: 't1', content: 'test it', status: 'pending' }]
  })
  assert.equal(todos.todos[0].content, 'test it')
  assert.equal(todoResult.details.todos.length, 1)

  await assert.rejects(
    updatePlan.execute('call-3', {
      plan: [
        { step: 'a', status: 'in_progress' },
        { step: 'b', status: 'in_progress' }
      ]
    }),
    /Invalid plan/
  )
})
