import { execFile } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, extname, join } from 'node:path'

/**
 * 系统字体族列表：
 * 优先用 fontconfig（macOS 上由 Homebrew 提供，几十毫秒），
 * 没有就退回扫字体目录、用文件名猜族名——够选择器用，不追求 100% 精确。
 */

const FC_PATHS = ['/opt/homebrew/bin/fc-list', '/usr/local/bin/fc-list', 'fc-list']

const FONT_DIRS = [
  '/System/Library/Fonts',
  '/System/Library/Fonts/Supplemental',
  '/Library/Fonts',
  join(homedir(), 'Library/Fonts')
]

const FONT_EXT = new Set(['.ttf', '.otf', '.ttc', '.otc', '.dfont'])

let cache: string[] | null = null

function runFcList(bin: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      ['--format', '%{family}\n'],
      { timeout: 5000, maxBuffer: 16 * 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          reject(error)
          return
        }
        resolve(stdout.split('\n'))
      }
    )
  })
}

async function fromFontconfig(): Promise<string[]> {
  for (const bin of FC_PATHS) {
    if (bin.includes('/') && !existsSync(bin)) continue
    try {
      const rows = await runFcList(bin)
      const names = rows
        // fc-list 多个族名用逗号分隔（含本地化名），取第一个
        .map((row) => row.split(',')[0].trim())
        // 以点开头的是系统内部字体，选择器里没意义
        .filter((name) => name.length > 0 && !name.startsWith('.'))
      if (names.length > 0) return names
    } catch {
      // 换下一个候选
    }
  }
  return []
}

function guessFamily(file: string): string {
  const raw = basename(file, extname(file))
  // 去掉 -Regular / BoldItalic 这类字重后缀，只留族名
  const cleaned = raw
    .replace(/[-_](Regular|Bold|Italic|Light|Medium|Thin|Black|Semibold|SemiBold|Heavy|Book|Condensed|Narrow|Oblique|Roman|W[0-9]{2,3})(Italic)?$/gi, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim()
  return cleaned || raw
}

function fromDirectories(): string[] {
  const names: string[] = []
  for (const dir of FONT_DIRS) {
    let entries: string[] = []
    try {
      entries = readdirSync(dir)
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!FONT_EXT.has(extname(entry).toLowerCase())) continue
      const family = guessFamily(entry)
      if (family) names.push(family)
    }
  }
  return names
}

/** 结果按族名去重并排序；进程内只算一次 */
export async function listSystemFonts(): Promise<string[]> {
  if (cache) return cache
  const primary = await fromFontconfig()
  const merged = [...new Set([...primary, ...fromDirectories()])]
  merged.sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
  cache = merged
  return cache
}
