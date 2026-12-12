import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { diffScans, isBinaryArtifact, scanWorkspace } from '../src/agent-host/artifact-scan.mjs'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'pi-artifacts-'))
  return { root, cleanup: () => rmSync(root, { recursive: true, force: true }) }
}

test('scan picks up files a script produced but ignores dependencies', () => {
  const { root, cleanup } = fixture()
  try {
    mkdirSync(join(root, 'node_modules', 'pkg'), { recursive: true })
    writeFileSync(join(root, 'node_modules', 'pkg', 'index.js'), 'x')
    const before = scanWorkspace(root)
    assert.equal(before.size, 0, 'node_modules must not be tracked')

    // 模拟脚本生成 Excel：内容不参与判断，只靠 stat
    writeFileSync(join(root, 'report.xlsx'), 'binary-ish')
    const after = scanWorkspace(root)
    const changes = diffScans(before, after)
    assert.deepEqual(
      changes.map((c) => [c.path, c.status]),
      [['report.xlsx', 'added']]
    )
  } finally {
    cleanup()
  }
})

test('a changed file is reported even without a text diff', () => {
  const { root, cleanup } = fixture()
  try {
    const file = join(root, 'data.bin')
    writeFileSync(file, 'aaa')
    const before = scanWorkspace(root)
    writeFileSync(file, 'aaaa-bbbb')
    const changes = diffScans(before, scanWorkspace(root))
    assert.equal(changes.length, 1)
    assert.equal(changes[0].status, 'modified')
    assert.equal(changes[0].size, 9)
  } finally {
    cleanup()
  }
})

test('untouched files are not reported', () => {
  const { root, cleanup } = fixture()
  try {
    writeFileSync(join(root, 'stable.txt'), 'same')
    const before = scanWorkspace(root)
    assert.deepEqual(diffScans(before, scanWorkspace(root)), [])
  } finally {
    cleanup()
  }
})

test('binary document types are recognized', () => {
  assert.equal(isBinaryArtifact('/tmp/report.xlsx'), true)
  assert.equal(isBinaryArtifact('/tmp/slides.PDF'), true)
  assert.equal(isBinaryArtifact('/tmp/notes.md'), false)
  assert.equal(isBinaryArtifact('/tmp/app.ts'), false)
})
