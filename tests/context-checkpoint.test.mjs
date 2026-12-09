import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createContextCheckpoint,
  normalizeContextCheckpoint,
  parseContextCheckpoint
} from '../src/agent-host/context-checkpoint.mjs'

const SUMMARY = `## Goal
Ship the desktop approval flow.

## Constraints & Preferences
- Keep existing dirty worktree intact
- Do not push without confirmation

## Progress
### Done
- [x] Add scoped grants
- [x] Add private config writes

### In Progress
- [ ] Verify web controls

### Blocked
- Waiting for a live runner

## Key Decisions
- **Narrow grants**: allow argv prefixes instead of whole tools

## Next Steps
1. Run tests
2. Report unverified boundaries

## Critical Context
- src/agent-host/policy.mjs`

test('structured compaction summary becomes a checkpoint', () => {
  const checkpoint = parseContextCheckpoint(SUMMARY)
  assert.equal(checkpoint.objective, 'Ship the desktop approval flow.')
  assert.deepEqual(checkpoint.constraints, [
    'Keep existing dirty worktree intact',
    'Do not push without confirmation'
  ])
  assert.deepEqual(checkpoint.completed, ['Add scoped grants', 'Add private config writes'])
  assert.deepEqual(checkpoint.pending, ['Verify web controls'])
  assert.deepEqual(checkpoint.blockers, ['Waiting for a live runner'])
  assert.deepEqual(checkpoint.decisions, ['**Narrow grants**: allow argv prefixes instead of whole tools'])
  assert.equal(checkpoint.nextAction, 'Run tests')
  assert.deepEqual(checkpoint.criticalContext, ['src/agent-host/policy.mjs'])
})

test('checkpoint records token and lineage metadata', () => {
  const previous = { id: 'previous-id' }
  const checkpoint = createContextCheckpoint({
    summary: SUMMARY,
    beforeTokens: 1200,
    afterTokens: 300,
    sourceMessageCount: 40,
    compactedMessageCount: 30,
    previous,
    now: 123
  })
  assert.equal(checkpoint.previousId, 'previous-id')
  assert.equal(checkpoint.beforeTokens, 1200)
  assert.equal(checkpoint.afterTokens, 300)
  assert.equal(checkpoint.createdAt, 123)
  assert.ok(checkpoint.id)
  assert.equal(normalizeContextCheckpoint(checkpoint).objective, checkpoint.objective)
  assert.equal(normalizeContextCheckpoint({ objective: '', nextAction: '' }), null)
})
