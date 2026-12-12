/**
 * 产物扫描：把「这一轮到底产出了哪些文件」从文本 diff 扩展到真实文件系统。
 *
 * 之前只有 write/edit 这类工具会记录改动，于是脚本生成的 Excel、PDF、图片
 * 天然不会出现在产物里——它们既没有统一 diff，也不是工具直接写的。
 * 这里用执行前后的轻量快照做差集：只看大小与修改时间，不读内容，
 * 因此对二进制文件同样有效，且开销与文件数量成正比。
 */
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/** 这些目录是依赖、构建产物与仓库内部状态，扫进来只会淹没真正的产物 */
const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.hg',
  '.svn',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.cache',
  '.turbo',
  '.venv',
  'venv',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.idea',
  '.vscode'
])

/** 单次扫描最多记这么多文件，避免超大仓库拖慢每一轮 */
const MAX_TRACKED_FILES = 20_000

/** 单个文件超过这个大小就不做时间戳比对，避免 stat 大文件本身成为负担 */
const MAX_TRACKED_BYTES = 512 * 1024 * 1024

/**
 * 扫一遍工作区，返回「相对路径 -> 大小/修改时间」。
 * 不跟随符号链接，避免把工作区外的东西算成产物。
 */
export function scanWorkspace(root) {
  const result = new Map()
  if (!root || !existsSync(root)) return result
  const walk = (dir) => {
    if (result.size >= MAX_TRACKED_FILES) return
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (result.size >= MAX_TRACKED_FILES) return
      // 跳过依赖与构建产物，也跳过隐藏目录（.git 等）
      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue
        walk(join(dir, entry.name))
        continue
      }
      if (!entry.isFile()) continue
      const full = join(dir, entry.name)
      try {
        const info = statSync(full)
        if (!info.isFile() || info.size > MAX_TRACKED_BYTES) continue
        result.set(relative(root, full).split(sep).join('/'), {
          size: info.size,
          mtimeMs: info.mtimeMs
        })
      } catch {
        // 权限不足或文件刚被删：跳过即可
      }
    }
  }
  walk(root)
  return result
}

/**
 * 比较两次扫描，找出新增或被改动的文件。
 * 纯文本改动不在这里判断——那条链路已有精确 diff，这里只补齐没被
 * write/edit 覆盖的产物（脚本生成的文件、二进制文件等）。
 */
export function diffScans(before, after) {
  const changes = []
  for (const [path, stamp] of after) {
    const prev = before.get(path)
    if (!prev) {
      changes.push({ path, size: stamp.size, status: 'added' })
      continue
    }
    // 大小或修改时间变了就算改动；ctime 不可靠，只用这两个
    if (prev.size !== stamp.size || prev.mtimeMs !== stamp.mtimeMs) {
      changes.push({ path, size: stamp.size, status: 'modified' })
    }
  }
  return changes
}

/** 常见二进制文档的类型判断，用于在产物列表里给出合适的图标与说明 */
const BINARY_EXTENSIONS = new Set([
  'xlsx',
  'xls',
  'xlsm',
  'docx',
  'doc',
  'pptx',
  'ppt',
  'pdf',
  'zip',
  'gz',
  'tar',
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'svg',
  'mp4',
  'mov',
  'mp3',
  'wav',
  'sqlite',
  'db'
])

/** 是否为不适合展示 diff 的二进制文件 */
export function isBinaryArtifact(path) {
  const ext = path.split('.').pop()?.toLowerCase() ?? ''
  return BINARY_EXTENSIONS.has(ext)
}
