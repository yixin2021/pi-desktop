import assert from 'node:assert/strict'
import test from 'node:test'
import { rankTools } from '../src/agent-host/auto-tools.mjs'

const TOOLS = [
  {
    name: 'browser_open',
    description: 'Open a web page in the built-in browser',
    parameters: { type: 'object', properties: { url: { type: 'string' } } }
  },
  {
    name: 'memory_search',
    description: 'Search long-term memory by keyword',
    parameters: { type: 'object', properties: { query: { type: 'string' } } }
  },
  {
    name: 'screenshot',
    description: 'Capture a screenshot of the current desktop',
    parameters: { type: 'object', properties: {} }
  },
  {
    name: 'git_status',
    description: 'Show working tree status',
    parameters: { type: 'object', properties: {} }
  },
  {
    name: 'mcp__crm__update',
    description: 'Update CRM record; requires apiKey and tenant',
    parameters: { type: 'object', properties: { apiKey: { type: 'string' } } }
  },
  {
    name: 'find_tools',
    description: 'Search tools',
    parameters: { type: 'object', properties: {} }
  }
]

test('BM25 search resolves Chinese aliases and exact names', () => {
  assert.equal(rankTools(TOOLS, '浏览器')[0].name, 'browser_open')
  assert.equal(rankTools(TOOLS, '截图')[0].name, 'screenshot')
  assert.equal(rankTools(TOOLS, 'memory search')[0].name, 'memory_search')
  assert.equal(rankTools(TOOLS, 'git_status')[0].name, 'git_status')
})

test('BM25 includes parameter text and excludes meta tools', () => {
  assert.equal(rankTools(TOOLS, 'apiKey')[0].name, 'mcp__crm__update')
  const results = rankTools(TOOLS, 'search tools', { metaTools: new Set(['find_tools']) })
  assert.equal(results.some((item) => item.name === 'find_tools'), false)
})

test('BM25 keeps active flags for already mounted tools', () => {
  const [first] = rankTools(TOOLS, 'screenshot', { activeNames: ['screenshot'] })
  assert.equal(first.name, 'screenshot')
  assert.equal(first.active, true)
})
