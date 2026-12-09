import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  buildLedgerIndex,
  latestLedgerSeq,
  ledgerFileFor,
  openEventLedger,
  readLedger
} from '../src/agent-host/event-ledger.mjs'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'pi-ledger-test-'))
  const agentDir = join(root, 'agent')
  const sessionFile = join(agentDir, 'sessions', 'project', 'session-1.jsonl')
  mkdirSync(join(agentDir, 'sessions', 'project'), { recursive: true })
  return { root, agentDir, sessionFile }
}

test('ledger appends sequenced events with redacted approval args', (t) => {
  const f = fixture()
  t.after(() => rmSync(f.root, { recursive: true, force: true }))
  const ledger = openEventLedger({
    agentDir: f.agentDir,
    sessionFile: f.sessionFile,
    sessionId: 'session-1',
    clock: () => 1234
  })
  assert.ok(ledger)
  assert.equal(ledger.file, ledgerFileFor(f.agentDir, f.sessionFile))

  const first = ledger.append('approval.requested', {
    requestId: 'req-1',
    toolName: 'bash',
    args: { command: 'echo hi', apiKey: 'super-secret' }
  })
  const second = ledger.append('approval.resolved', {
    requestId: 'req-1',
    decision: 'once'
  })
  ledger.append('usage', { totalTokens: 42, accessToken: 'secret-token' })
  assert.equal(first.seq, 1)
  assert.equal(second.seq, 2)
  assert.equal(first.version, 1)
  assert.equal(first.sessionId, 'session-1')
  assert.equal(first.at, 1234)
  assert.equal(first.data.args.apiKey, '[redacted]')
  assert.equal(first.data.args.command, 'echo hi')

  const events = readLedger(ledger.file)
  assert.equal(events.length, 3)
  assert.equal(events[1].data.decision, 'once')
  assert.equal(events[2].data.totalTokens, 42)
  assert.equal(events[2].data.accessToken, '[redacted]')
  assert.equal(latestLedgerSeq(ledger.file), 3)
  const index = buildLedgerIndex(events)
  assert.equal(index.lastSeq, 3)
  assert.equal(index.byType.get('approval.requested').length, 1)
  assert.equal(index.byRequestId.get('req-1').length, 2)
  assert.equal(statSync(ledger.file).mode & 0o777, 0o600)

  const reopened = openEventLedger({
    agentDir: f.agentDir,
    sessionFile: f.sessionFile,
    sessionId: 'session-1'
  })
  const third = reopened.append('run.started', {})
  assert.equal(third.seq, 4)
})

test('stale approvals expire on reopen while resolved requests stay closed', (t) => {
  const f = fixture()
  t.after(() => rmSync(f.root, { recursive: true, force: true }))
  const first = openEventLedger({
    agentDir: f.agentDir,
    sessionFile: f.sessionFile,
    sessionId: 'session-1'
  })
  first.append('approval.requested', { requestId: 'req-open', toolName: 'write' })
  first.append('approval.requested', { requestId: 'req-done', toolName: 'bash' })
  first.append('approval.resolved', { requestId: 'req-done', decision: 'deny' })
  assert.deepEqual(
    first.pendingApprovals().map((event) => event.data.requestId),
    ['req-open']
  )

  const reopened = openEventLedger({
    agentDir: f.agentDir,
    sessionFile: f.sessionFile,
    sessionId: 'session-1'
  })
  const expired = reopened.expirePendingApprovals('host restarted')
  assert.equal(expired.length, 1)
  assert.equal(expired[0].type, 'approval.expired')
  assert.equal(expired[0].data.requestId, 'req-open')
  assert.equal(reopened.pendingApprovals().length, 0)
})

test('malformed trailing lines do not break ledger reads', (t) => {
  const f = fixture()
  t.after(() => rmSync(f.root, { recursive: true, force: true }))
  const ledger = openEventLedger({
    agentDir: f.agentDir,
    sessionFile: f.sessionFile,
    sessionId: 'session-1'
  })
  ledger.append('run.started', {})
  writeFileSync(ledger.file, `${JSON.stringify({ version: 1, seq: 1, type: 'run.started' })}\n{broken`)
  const events = readLedger(ledger.file)
  assert.equal(events.length, 1)
  assert.equal(latestLedgerSeq(ledger.file), 1)
})
