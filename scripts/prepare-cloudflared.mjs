import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const VERSION = process.env.CLOUDFLARED_VERSION || '2026.12.0'
const ARCHIVE = 'cloudflared-darwin-arm64.tgz'
const URL = `https://github.com/cloudflare/cloudflared/releases/download/${VERSION}/${ARCHIVE}`
const outputDir = resolve('resources', 'cloudflared')
const output = join(outputDir, 'cloudflared')

if (process.platform !== 'darwin' || process.arch !== 'arm64') {
  console.log(`[cloudflared] 跳过：当前构建目标为 ${process.platform}-${process.arch}`)
  process.exit(0)
}

mkdirSync(outputDir, { recursive: true })
if (existsSync(output)) {
  try {
    const installed = execFileSync(output, ['--version'], { encoding: 'utf8' }).trim()
    if (installed.includes(VERSION)) {
      chmodSync(output, 0o755)
      console.log(`[cloudflared] 已就绪 ${installed}`)
      process.exit(0)
    }
  } catch {
    // 旧文件不可用时重新下载
  }
}

const tempDir = mkdtempSync(join(tmpdir(), 'pi-cloudflared-'))
try {
  const archivePath = join(tempDir, ARCHIVE)
  console.log(`[cloudflared] 下载 ${VERSION}`)
  const response = await fetch(URL, { redirect: 'follow' })
  if (!response.ok) throw new Error(`下载失败：HTTP ${response.status}`)
  writeFileSync(archivePath, Buffer.from(await response.arrayBuffer()))
  execFileSync('tar', ['-xzf', archivePath, '-C', tempDir], { stdio: 'inherit' })
  const extracted = join(tempDir, 'cloudflared')
  if (!existsSync(extracted)) throw new Error('压缩包中没有 cloudflared 可执行文件')
  copyFileSync(extracted, output)
  chmodSync(output, 0o755)
  console.log(`[cloudflared] 已写入 ${output}`)
} finally {
  rmSync(tempDir, { recursive: true, force: true })
}
