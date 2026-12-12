import assert from 'node:assert/strict'
import test from 'node:test'
import {
  discoverModels,
  modelsEndpointFor,
  normalizeDiscoveredModels
} from '../src/agent-host/model-discovery.mjs'

test('builds the right model endpoint per API flavour', () => {
  assert.equal(modelsEndpointFor('https://api.example.com'), 'https://api.example.com/v1/models')
  assert.equal(modelsEndpointFor('https://api.example.com/'), 'https://api.example.com/v1/models')
  assert.equal(modelsEndpointFor('https://api.example.com/v1'), 'https://api.example.com/v1/models')
  // 已经指向 /models 就不再拼一层
  assert.equal(modelsEndpointFor('https://api.example.com/v1/models'), 'https://api.example.com/v1/models')
  assert.equal(
    modelsEndpointFor('https://api.anthropic.com', 'anthropic-messages'),
    'https://api.anthropic.com/v1/models'
  )
  assert.equal(
    modelsEndpointFor('https://generativelanguage.googleapis.com', 'google-generative-ai'),
    'https://generativelanguage.googleapis.com/v1beta/models'
  )
  // 缺协议头时不猜，交给调用方报错
  assert.equal(modelsEndpointFor('api.example.com'), '')
  assert.equal(modelsEndpointFor(''), '')
})

test('reads OpenAI-style data[] and strips the Gemini models/ prefix', () => {
  const openai = normalizeDiscoveredModels({
    data: [{ id: 'gpt-4o' }, { id: 'gpt-5', display_name: 'GPT-5' }]
  })
  assert.deepEqual(openai.map((m) => m.id), ['gpt-4o', 'gpt-5'])
  assert.equal(openai[1].name, 'GPT-5')

  const gemini = normalizeDiscoveredModels({
    models: [{ name: 'models/gemini-2.5-pro', displayName: 'Gemini 2.5 Pro' }]
  })
  assert.deepEqual(gemini.map((m) => m.id), ['gemini-2.5-pro'])
})

test('captures context window when the endpoint reports one', () => {
  const models = normalizeDiscoveredModels({
    data: [{ id: 'ctx', context_length: 128000, max_tokens: 8192 }]
  })
  assert.equal(models[0].contextWindow, 128000)
  assert.equal(models[0].maxTokens, 8192)
})

test('drops duplicates and empty ids', () => {
  const models = normalizeDiscoveredModels({ data: [{ id: 'a' }, { id: 'a' }, { id: '' }, {}] })
  assert.deepEqual(models.map((m) => m.id), ['a'])
})

function fakeFetch(payload, init = {}) {
  return async (url, options) => {
    init.seen = { url, options }
    const { status = 200 } = init
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText: status === 401 ? 'Unauthorized' : 'OK',
      async json() {
        return payload
      }
    }
  }
}

test('sends the bearer token and returns the models', async () => {
  const init = {}
  const result = await discoverModels({
    baseUrl: 'https://api.example.com',
    api: 'openai-completions',
    apiKey: 'sk-secret',
    fetchImpl: fakeFetch({ data: [{ id: 'm1' }] }, init)
  })
  assert.deepEqual(result.models.map((m) => m.id), ['m1'])
  assert.equal(result.endpoint, 'https://api.example.com/v1/models')
  assert.equal(init.seen.options.headers.Authorization, 'Bearer sk-secret')
})

test('uses x-api-key for anthropic', async () => {
  const init = {}
  await discoverModels({
    baseUrl: 'https://api.anthropic.com',
    api: 'anthropic-messages',
    apiKey: 'sk-ant',
    fetchImpl: fakeFetch({ data: [{ id: 'claude' }] }, init)
  })
  assert.equal(init.seen.options.headers['x-api-key'], 'sk-ant')
  assert.equal(init.seen.options.headers.Authorization, undefined)
})

test('surfaces auth failures instead of returning an empty list', async () => {
  await assert.rejects(
    () =>
      discoverModels({
        baseUrl: 'https://api.example.com',
        apiKey: 'bad',
        fetchImpl: fakeFetch({}, { status: 401 })
      }),
    /鉴权失败/
  )
})

test('a payload with no models is an error, not silence', async () => {
  await assert.rejects(
    () => discoverModels({ baseUrl: 'https://api.example.com', fetchImpl: fakeFetch({ data: [] }) }),
    /没有返回任何模型/
  )
})

test('rejects a baseUrl without a protocol', async () => {
  await assert.rejects(
    () => discoverModels({ baseUrl: 'api.example.com', fetchImpl: fakeFetch({ data: [{ id: 'x' }] }) }),
    /http/
  )
})
