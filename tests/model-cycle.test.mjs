import assert from 'node:assert/strict'
import test from 'node:test'
import { nextModel } from '../src/renderer/src/lib/model-cycle.ts'

const models = [
  { provider: 'openai', id: 'a', name: 'A', reasoning: false, contextWindow: 1000, maxTokens: 100 },
  { provider: 'openai', id: 'b', name: 'B', reasoning: false, contextWindow: 1000, maxTokens: 100 },
  { provider: 'anthropic', id: 'c', name: 'C', reasoning: true, contextWindow: 2000, maxTokens: 200 }
]

test('cycles forward and wraps around the enabled models', () => {
  assert.equal(nextModel(models, models[0])?.id, 'b')
  assert.equal(nextModel(models, models[2])?.id, 'a')
})

test('cycles backward and starts from the first model when current is out of scope', () => {
  assert.equal(nextModel(models, models[0], -1)?.id, 'c')
  assert.equal(nextModel(models, { ...models[0], id: 'missing' })?.id, 'a')
})

test('returns null when no models are enabled', () => {
  assert.equal(nextModel([], models[0]), null)
})
