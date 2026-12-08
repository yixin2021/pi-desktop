/**
 * electron-builder afterPack 钩子：清理运行时用不到的文件。
 *
 * 体积大头不是业务代码（app.asar 只有 5M），而是 pi SDK 的传递依赖：
 * openai / @anthropic-ai / @google / @aws-sdk 这几家 SDK 加起来 100M+，
 * 里面塞了大量 source map 与 TypeScript 源码，运行时全都用不到。
 *
 * 只删这两类「运行时绝不会 import」的文件：
 * - `.map`：source map，只在调试时用
 * - `.ts`（非 .d.ts）：TypeScript 源码，运行的是编译后的 .js
 *
 * 刻意不按文件名匹配：pi SDK 的 dist/utils/changelog.js 是真实运行时模块，
 * 早期版本按 changelog 名字匹配把它删掉，直接让 agent 起不来。
 */
const { execFileSync } = require('node:child_process')
const { chmodSync, readdirSync, statSync, rmSync } = require('node:fs')
const { join, extname, resolve } = require('node:path')

/**
 * 目录名命中这些就整目录删掉：只放测试与覆盖率报告。
 *
 * 不要加 docs / doc：pi SDK 里有 dist/doc/directives.js 这类真实运行时模块，
 * 按目录名猜「这是文档」会直接把 agent 搞挂（踩过两次）。
 */
const DROP_DIRS = new Set(['test', 'tests', '__tests__', 'coverage'])

function shouldDropFile(name) {
  const ext = extname(name)
  if (ext === '.map') return true
  if (ext === '.ts' && !name.endsWith('.d.ts')) return true
  return false
}

let removedBytes = 0
let removedFiles = 0

function ensurePtyHelper(appOutDir) {
  if (process.platform === 'win32') return
  const dir = resolve(appOutDir, 'resources', 'app.asar.unpacked', 'node_modules', 'node-pty', 'prebuilds', `${process.platform}-${process.arch}`)
  const helper = join(dir, 'spawn-helper')
  try {
    if (statSync(helper).isFile()) chmodSync(helper, 0o755)
  } catch {
    // node-pty 使用 other 提供的构建时可能不含该文件，跳过即可
  }
}

function dirSize(dir) {
  let total = 0
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) total += dirSize(full)
    else {
      try {
        total += statSync(full).size
      } catch {
        // ignore
      }
    }
  }
  return total
}

function walk(dir) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (DROP_DIRS.has(entry.name)) {
        try {
          const size = dirSize(full)
          rmSync(full, { recursive: true, force: true })
          removedBytes += size
          removedFiles += 1
        } catch {
          // 删不掉就跳过，不影响打包
        }
        continue
      }
      walk(full)
      continue
    }
    if (!entry.isFile()) continue
    if (!shouldDropFile(entry.name)) continue
    try {
      const size = statSync(full).size
      rmSync(full, { force: true })
      removedBytes += size
      removedFiles += 1
    } catch {
      // 同上
    }
  }
}

exports.default = async function afterPack(context) {
  const appOutDir = context.appOutDir
  const appPath = join(appOutDir, `${context.packager.appInfo.productFilename}.app`)
  const resources = join(appPath, 'Contents', 'Resources')
  const unpacked = join(resources, 'app.asar.unpacked', 'node_modules')

  const before = dirSize(unpacked)
  walk(unpacked)
  ensurePtyHelper(appOutDir)
  const after = dirSize(unpacked)

  console.log(
    `[slim] 清理 ${removedFiles} 项，${(before / 1024 / 1024).toFixed(1)}M -> ${(after / 1024 / 1024).toFixed(1)}M`
  )

  // electron-builder 的 ad-hoc 签名默认用 "Electron" 作为签名标识，
  // 与 Info.plist 的 CFBundleIdentifier 不一致时 macOS 会拒绝系统通知
  // （UNErrorDomain error 1）。先保留嵌套组件各自的标识重签，
  // 再用应用 bundle id 重签主包，避免 Framework 的脚手架签名与资源封装不一致。
  if (process.platform === 'darwin') {
    try {
      const frameworks = join(appPath, 'Contents', 'Frameworks')
      for (const entry of readdirSync(frameworks, { withFileTypes: true })) {
        if (
          !entry.isDirectory() ||
          (!entry.name.endsWith('.framework') && !entry.name.endsWith('.app'))
        ) {
          continue
        }
        execFileSync(
          'codesign',
          ['--force', '--deep', '--sign', '-', join(frameworks, entry.name)],
          { stdio: 'pipe' }
        )
      }
      execFileSync(
        'codesign',
        ['--force', '--sign', '-', '--identifier', context.packager.appInfo.id, appPath],
        { stdio: 'pipe' }
      )
      console.log(`[sign] 已按 ${context.packager.appInfo.id} 重新 ad-hoc 签名`)
    } catch (error) {
      console.warn(`[sign] 重新签名失败（通知可能不可用）: ${String(error)}`)
    }
  }
}
