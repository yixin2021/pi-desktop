const { chmodSync, existsSync } = require('node:fs')
const { join } = require('node:path')

const helper = join(
  __dirname,
  '..',
  'node_modules',
  'node-pty',
  'prebuilds',
  `${process.platform}-${process.arch}`,
  'spawn-helper'
)

if (process.platform !== 'win32' && existsSync(helper)) chmodSync(helper, 0o755)
