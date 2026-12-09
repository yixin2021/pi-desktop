import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  controlSubagentRun,
  listSubagentRuns,
  readSubagentRun,
  startSubagentWatcher
} from '../src/main/subagents.ts'

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'pi-subagents-test-'))
  const agentDir = join(root, 'agent')
  const workspace = join(root, 'workspace')
  const sessionDir = join(agentDir, 'sessions', 'project')
  const sessionFile = join(sessionDir, 'session-1.jsonl')
  const tempRoot = join(root, 'temp-root')
  mkdirSync(sessionDir, { recursive: true })
  mkdirSync(workspace, { recursive: true })
  const asyncDir = join(tempRoot, 'async-subagent-runs', 'run-1')
  mkdirSync(asyncDir, { recursive: true })
  return { root, agentDir, workspace, sessionFile, tempRoot, asyncDir }
}

function writeStatus(asyncDir, patch = {}) {
  writeFileSync(
    join(asyncDir, 'status.json'),
    JSON.stringify({
      runId: 'run-1',
      sessionId: 'session-file',
      cwd: '/tmp/workspace',
      state: 'running',
      startedAt: 1000,
      lastUpdate: 2000,
      currentStep: 0,
      steps: [{ agent: 'worker', description: 'do the thing', status: 'running' }],
      totalTokens: 123,
      totalCost: 0.01,
      turnCount: 2,
      ...patch
    })
  )
}

test('live pi-subagents status is merged with final artifacts', async (t) => {
  const f = fixture()
  const previousAgentDir = process.env.PI_CODING_AGENT_DIR
  const previousTempRoot = process.env.PI_SUBAGENTS_TEMP_ROOT
  process.env.PI_CODING_AGENT_DIR = f.agentDir
  process.env.PI_SUBAGENTS_TEMP_ROOT = f.tempRoot
  t.after(() => {
    process.env.PI_CODING_AGENT_DIR = previousAgentDir
    process.env.PI_SUBAGENTS_TEMP_ROOT = previousTempRoot
    rmSync(f.root, { recursive: true, force: true })
  })

  writeStatus(f.asyncDir, {
    sessionId: f.sessionFile,
    cwd: f.workspace
  })
  writeFileSync(join(f.asyncDir, 'output-1.log'), 'live output\n')

  const running = listSubagentRuns({
    sessionFile: f.sessionFile,
    sessionId: 'session-1'
  })
  assert.equal(running.length, 1)
  assert.equal(running[0].runId, 'run-1')
  assert.equal(running[0].status, 'running')
  assert.equal(running[0].live, true)
  assert.equal(running[0].agent, 'worker')
  assert.equal(running[0].task, 'do the thing')
  assert.equal(running[0].totalTokens, 123)
  assert.equal(running[0].currentStep, 0)
  assert.equal(running[0].stepCount, 1)

  const liveDetail = readSubagentRun({
    sessionFile: f.sessionFile,
    sessionId: 'session-1',
    runId: 'run-1',
    agent: 'worker'
  })
  assert.equal(liveDetail?.output, 'live output\n')
})

test('watcher emits when status.json changes', async (t) => {
  const f = fixture()
  const previousAgentDir = process.env.PI_CODING_AGENT_DIR
  const previousTempRoot = process.env.PI_SUBAGENTS_TEMP_ROOT
  process.env.PI_CODING_AGENT_DIR = f.agentDir
  process.env.PI_SUBAGENTS_TEMP_ROOT = f.tempRoot
  t.after(() => {
    process.env.PI_CODING_AGENT_DIR = previousAgentDir
    process.env.PI_SUBAGENTS_TEMP_ROOT = previousTempRoot
    rmSync(f.root, { recursive: true, force: true })
  })

  const updates = []
  const stop = startSubagentWatcher((update) => updates.push(update))
  t.after(() => stop())

  writeStatus(f.asyncDir, { sessionId: f.sessionFile, cwd: f.workspace, state: 'running' })
  const deadline = Date.now() + 5000
  while (updates.length === 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.ok(updates.length > 0, 'expected a subagent status update')
  assert.equal(updates[0].runId, 'run-1')
  assert.equal(updates[0].cwd, f.workspace)
})

test('control writes scoped stop and steer requests', async (t) => {
  const f = fixture()
  const previousTempRoot = process.env.PI_SUBAGENTS_TEMP_ROOT
  process.env.PI_SUBAGENTS_TEMP_ROOT = f.tempRoot
  t.after(() => {
    process.env.PI_SUBAGENTS_TEMP_ROOT = previousTempRoot
    rmSync(f.root, { recursive: true, force: true })
  })

  writeStatus(f.asyncDir, {
    sessionId: f.sessionFile,
    cwd: f.workspace,
    state: 'running'
  })

  const stop = controlSubagentRun({
    sessionFile: f.sessionFile,
    sessionId: 'session-1',
    runId: 'run-1',
    action: 'stop'
  })
  assert.equal(stop.ok, true)
  const stopDir = join(f.asyncDir, 'control', 'stop-requests')
  const stopFiles = readdirSync(stopDir)
  assert.equal(stopFiles.length, 1)
  const stopRequest = JSON.parse(readFileSync(join(stopDir, stopFiles[0]), 'utf8'))
  assert.equal(stopRequest.type, 'stop')
  assert.ok(stopRequest.ts > 0)

  const steer = controlSubagentRun({
    sessionFile: f.sessionFile,
    sessionId: 'session-1',
    runId: 'run-1',
    action: 'steer',
    message: 'focus on tests'
  })
  assert.equal(steer.ok, true)
  const steerDir = join(f.asyncDir, 'control', 'steer-requests')
  const steerFiles = readdirSync(steerDir)
  assert.equal(steerFiles.length, 1)
  const steerRequest = JSON.parse(readFileSync(join(steerDir, steerFiles[0]), 'utf8'))
  assert.equal(steerRequest.type, 'steer')
  assert.equal(steerRequest.message, 'focus on tests')
  assert.equal(steerRequest.mode, 'steer')

  const wrongSession = controlSubagentRun({
    sessionFile: join(f.root, 'other-session.jsonl'),
    sessionId: 'other-session',
    runId: 'run-1',
    action: 'stop'
  })
  assert.equal(wrongSession.ok, false)

  writeStatus(f.asyncDir, {
    sessionId: f.sessionFile,
    cwd: f.workspace,
    state: 'complete'
  })
  const finished = controlSubagentRun({
    sessionFile: f.sessionFile,
    sessionId: 'session-1',
    runId: 'run-1',
    action: 'stop'
  })
  assert.equal(finished.ok, false)
})
