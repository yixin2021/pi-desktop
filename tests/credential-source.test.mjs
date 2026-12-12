import assert from 'node:assert/strict'
import test from 'node:test'
import { apiKeyProviderIds, credentialSourceFor } from '../src/agent-host/credential-source.mjs'

test('collects providers that carry an apiKey in models.json', () => {
  const ids = apiKeyProviderIds({
    providers: {
      custom: { api: 'openai-completions', apiKey: 'sk-1' },
      empty: { api: 'openai-completions', apiKey: '' },
      absent: { api: 'openai-completions' },
      sdk: { api: 'sdk' }
    }
  })
  assert.deepEqual([...ids], ['custom'])
})

test('tolerates missing or malformed models.json', () => {
  assert.equal(apiKeyProviderIds(null).size, 0)
  assert.equal(apiKeyProviderIds({}).size, 0)
  assert.equal(apiKeyProviderIds({ providers: 'nope' }).size, 0)
})

test('a models.json key means Clear API Key, not Sign out', () => {
  const ids = apiKeyProviderIds({ providers: { custom: { apiKey: 'sk' } } })
  // 这是用户报的问题：自定义供应商之前会显示「退出登录」，点了清不掉任何东西
  assert.equal(credentialSourceFor('custom', ids, true), 'models')
})

test('a login credential means Sign out', () => {
  assert.equal(credentialSourceFor('anthropic', new Set(), true), 'auth')
})

test('no credential at all yields null', () => {
  assert.equal(credentialSourceFor('nothing', new Set(), false), null)
})

test('models.json key wins when both exist', () => {
  const ids = apiKeyProviderIds({ providers: { both: { apiKey: 'sk' } } })
  assert.equal(credentialSourceFor('both', ids, true), 'models')
})
