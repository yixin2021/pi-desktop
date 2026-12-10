import assert from 'node:assert/strict'
import test from 'node:test'
import { mergeMarketPackages, PACKAGE_MARKET } from '../src/renderer/src/lib/marketplace.ts'

test('bundled subagents stay out of the plugin market', () => {
  const curated = PACKAGE_MARKET.find((pkg) => pkg.source === 'npm:pi-subagents')
  assert.equal(curated, undefined)

  const remote = [
    {
      source: 'npm:pi-subagents',
      name: 'pi-subagents',
      description: 'remote copy',
      tags: ['子代理']
    },
    {
      source: 'npm:pi-memory',
      name: 'pi-memory',
      description: 'remote memory',
      tags: ['记忆']
    }
  ]
  const merged = mergeMarketPackages(PACKAGE_MARKET, remote)
  assert.equal(merged.some((pkg) => pkg.source === 'npm:pi-subagents'), false)
  assert.equal(merged.some((pkg) => pkg.source === 'npm:pi-memory'), true)
})
