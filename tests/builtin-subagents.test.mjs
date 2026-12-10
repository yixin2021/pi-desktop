import assert from 'node:assert/strict'
import test from 'node:test'
import { withoutDuplicateSubagentExtension } from '../src/agent-host/builtin-subagents.mjs'

const bundled = '/app/node_modules/pi-subagents/bundle/index.js'
const globalCopy = '/home/user/.pi/agent/npm/node_modules/pi-subagents/bundle/index.js'

function extension(path, toolNames) {
  return { path, tools: new Map(toolNames.map((name) => [name, {}])) }
}

test('keeps the bundled subagent extension and drops the global copy', () => {
  const other = extension('/home/user/.pi/agent/extensions/orca.ts', ['orca'])
  const result = withoutDuplicateSubagentExtension(
    {
      extensions: [extension(bundled, ['subagent']), extension(globalCopy, ['subagent']), other],
      errors: [
        { path: globalCopy, error: 'Tool "subagent" conflicts with bundled copy' },
        { path: other.path, error: 'unrelated failure' }
      ]
    },
    bundled
  )

  assert.deepEqual(
    result.extensions.map((item) => item.path),
    [bundled, other.path]
  )
  assert.deepEqual(result.errors, [{ path: other.path, error: 'unrelated failure' }])
})

test('keeps the global copy when the bundled extension registered no tools', () => {
  const input = {
    extensions: [extension(bundled, []), extension(globalCopy, ['subagent'])],
    errors: []
  }
  assert.equal(withoutDuplicateSubagentExtension(input, bundled), input)
})

test('leaves results untouched when the bundled extension is missing', () => {
  const input = { extensions: [extension(globalCopy, ['subagent'])], errors: [] }
  assert.equal(withoutDuplicateSubagentExtension(input, bundled), input)
})
