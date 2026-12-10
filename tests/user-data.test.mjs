import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { mergeLegacyUserData } from '../src/main/user-data.ts'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'pi-user-data-'))
  return { root, current: join(root, 'pi-desktop') }
}

test('merges every legacy directory instead of stopping at the first', () => {
  const { root, current } = fixture()
  const older = join(root, 'pi-harness')
  const newer = join(root, 'Pi Harness')
  mkdirSync(older, { recursive: true })
  mkdirSync(newer, { recursive: true })
  writeFileSync(join(older, 'settings.json'), '{"workspace":"/old"}')
  writeFileSync(join(newer, 'thread-order.json'), '["a"]')

  const merged = mergeLegacyUserData(current)

  assert.deepEqual(merged, [older, newer])
  assert.equal(readFileSync(join(current, 'settings.json'), 'utf8'), '{"workspace":"/old"}')
  assert.equal(readFileSync(join(current, 'thread-order.json'), 'utf8'), '["a"]')
  assert.equal(existsSync(older), true)
})

test('skips chromium lock files during migration', () => {
  const { root, current } = fixture()
  const legacy = join(root, 'pi-harness')
  mkdirSync(legacy, { recursive: true })
  writeFileSync(join(legacy, 'settings.json'), '{"workspace":"/old"}')
  writeFileSync(join(legacy, 'SingletonLock'), '')
  writeFileSync(join(legacy, 'DevToolsActivePort'), '9223')

  assert.deepEqual(mergeLegacyUserData(current), [legacy])
  assert.equal(readFileSync(join(current, 'settings.json'), 'utf8'), '{"workspace":"/old"}')
  assert.equal(existsSync(join(current, 'SingletonLock')), false)
  assert.equal(existsSync(join(current, 'DevToolsActivePort')), false)
})

test('returns early when the current directory already exists', () => {
  const { root, current } = fixture()
  const legacy = join(root, 'pi-harness')
  mkdirSync(current, { recursive: true })
  mkdirSync(legacy, { recursive: true })
  writeFileSync(join(current, 'settings.json'), '{"workspace":"/current"}')
  writeFileSync(join(legacy, 'settings.json'), '{"workspace":"/old"}')

  assert.deepEqual(mergeLegacyUserData(current), [])
  assert.equal(readFileSync(join(current, 'settings.json'), 'utf8'), '{"workspace":"/current"}')
})

test('ignores the current directory and missing legacy directories', () => {
  const { root, current } = fixture()
  mkdirSync(join(root, 'pi-desktop'), { recursive: true })

  assert.deepEqual(mergeLegacyUserData(current, ['pi-desktop', 'missing']), [])
})
