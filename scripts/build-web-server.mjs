import { build } from 'esbuild'
import { mkdir } from 'node:fs/promises'

await mkdir('out/web-server', { recursive: true })

await build({
  entryPoints: ['src/web/main.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: 'out/web-server/index.cjs',
  packages: 'external',
  sourcemap: true,
  logLevel: 'info'
})
