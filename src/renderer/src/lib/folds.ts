import type { CodeFold } from '../../../shared/protocol'

/**
 * 从源码里解析可折叠的块：函数/方法、类、以及缩进语言（Python）的块。
 * 只做轻量语法扫描，不追求完整解析；宁可少折叠，也不要把结构拆错。
 */

const C_LIKE = new Set([
  'typescript',
  'javascript',
  'json',
  'css',
  'scss',
  'less',
  'java',
  'kotlin',
  'swift',
  'go',
  'rust',
  'c',
  'cpp',
  'csharp',
  'php',
  'dart',
  'objectivec',
  'graphql'
])

const INDENT_LIKE = new Set(['python', 'yaml', 'ini', 'makefile', 'ruby'])

interface ScannedLine {
  /** 该行去掉字符串/注释后的代码部分，用于结构判断 */
  code: string
  /** 行内未闭合的块注释状态在扫描后是否延续到下一行 */
  inBlockComment: boolean
}

/** 逐行剥掉字符串与注释，得到可安全统计括号的代码文本 */
function scanLines(lines: string[], language: string): ScannedLine[] {
  const result: ScannedLine[] = []
  let inBlockComment = false
  const slashComments = language !== 'python' && language !== 'ruby' && language !== 'yaml' && language !== 'ini'

  for (const line of lines) {
    let out = ''
    let quote: string | null = null
    for (let index = 0; index < line.length; index++) {
      const char = line[index]
      const next = line[index + 1]

      if (inBlockComment) {
        if (char === '*' && next === '/') {
          inBlockComment = false
          index++
        }
        continue
      }
      if (quote) {
        if (char === '\\') {
          index++
          continue
        }
        if (char === quote) quote = null
        continue
      }
      if (char === '/' && next === '*') {
        inBlockComment = true
        index++
        continue
      }
      if (slashComments && char === '/' && next === '/') break
      if (char === '#' && (language === 'python' || language === 'ruby' || language === 'yaml' || language === 'bash' || language === 'ini' || language === 'makefile')) break
      if (char === '"' || char === "'" || char === '`') {
        quote = char
        continue
      }
      out += char
    }
    result.push({ code: out, inBlockComment })
  }
  return result
}

function indentOf(line: string): number {
  const match = /^[\t ]*/.exec(line)
  if (!match) return 0
  let width = 0
  for (const char of match[0]) width += char === '\t' ? 2 : 1
  return width
}

/** 用声明行生成折叠标题：压掉多余空白，最长 64 字符 */
function labelOf(line: string): string {
  const trimmed = line.trim().replace(/\s+/g, ' ')
  if (trimmed.length <= 64) return trimmed
  return `${trimmed.slice(0, 64)}…`
}

function kindOf(line: string): CodeFold['kind'] {
  const text = line.trim()
  if (/^(export\s+)?(default\s+)?(abstract\s+)?(class|interface|enum|struct|trait|protocol|type)\b/.test(text)) {
    return 'class'
  }
  if (/^(export\s+)?(async\s+)?(function|def|func|fn|sub|fun|void|public|private|protected|static|override)\b/.test(text)) {
    return 'function'
  }
  if (/^(export\s+)?(const|let|var)\s+\w+\s*=\s*(async\s*)?(\(|function)/.test(text)) return 'function'
  if (/^(export\s+)?(const|let|var)\s+\w+\s*=/.test(text)) return 'block'
  if (/^\w[\w.$<>[\], ]*\s*\([^;]*\)\s*(:\s*[^{]+)?\{\s*$/.test(text)) return 'function'
  return 'block'
}

/** 花括号语言：按括号深度配对，把以 `{` 结尾的行视为块开始 */
function braceFolds(lines: string[], scanned: ScannedLine[]): CodeFold[] {
  const folds: CodeFold[] = []
  const stack: Array<{ line: number; depth: number; kind: CodeFold['kind'] }> = []
  let depth = 0

  for (let index = 0; index < scanned.length; index++) {
    const { code } = scanned[index]
    const before = depth
    for (const char of code) {
      if (char === '{') depth++
      else if (char === '}') depth--
    }
    // 该行整体在闭合（depth 降到 before 以下）时结束对应的块
    while (stack.length > 0 && depth < stack[stack.length - 1].depth) {
      const open = stack.pop()
      if (!open) break
      const end = index
      if (end > open.line) {
        folds.push({
          start: open.line + 1,
          end: end + 1,
          label: labelOf(lines[open.line] ?? ''),
          kind: open.kind
        })
      }
    }
    if (depth > before && code.trim().endsWith('{')) {
      stack.push({ line: index, depth: before + 1, kind: kindOf(lines[index] ?? '') })
    }
  }

  // 未闭合的块（文件截断或语法错误）延伸到末尾，避免用户看不到折叠标记
  while (stack.length > 0) {
    const open = stack.pop()
    if (!open) break
    if (scanned.length - 1 > open.line) {
      folds.push({
        start: open.line + 1,
        end: scanned.length,
        label: labelOf(lines[open.line] ?? ''),
        kind: open.kind
      })
    }
  }
  return folds
}

/** 缩进语言：以 `:` 结尾的行开启块，缩进回退时结束 */
function indentFolds(lines: string[], scanned: ScannedLine[]): CodeFold[] {
  const folds: CodeFold[] = []
  const stack: Array<{ line: number; indent: number; kind: CodeFold['kind'] }> = []

  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]
    if (!raw.trim()) continue
    const indent = indentOf(raw)

    while (stack.length > 0 && indent <= stack[stack.length - 1].indent) {
      const open = stack.pop()
      if (!open) break
      const end = index
      if (end > open.line + 1) {
        folds.push({
          start: open.line + 1,
          end,
          label: labelOf(lines[open.line] ?? ''),
          kind: open.kind
        })
      }
    }

    const code = scanned[index].code.trimEnd()
    if (code.endsWith(':') && !code.trimStart().startsWith('#')) {
      stack.push({ line: index, indent, kind: kindOf(lines[index] ?? '') })
    }
  }

  while (stack.length > 0) {
    const open = stack.pop()
    if (!open) break
    if (lines.length - 1 > open.line + 1) {
      folds.push({
        start: open.line + 1,
        end: lines.length,
        label: labelOf(lines[open.line] ?? ''),
        kind: open.kind
      })
    }
  }
  return folds
}

/** 顶层连续的 import/require 行合并成一个可折叠段 */
function importFolds(lines: string[]): CodeFold[] {
  const isImport = (line: string): boolean => /^\s*(import\b|from\s+\S+\s+import\b|#include\b|using\s+\S|require\()/.test(line)
  const folds: CodeFold[] = []
  let start = -1
  for (let index = 0; index <= lines.length; index++) {
    const line = lines[index]
    const matches = line !== undefined && isImport(line)
    if (matches && start < 0) start = index
    if (!matches && start >= 0) {
      // 允许中间夹空行，但末尾空行不算进折叠段
      let end = index
      while (end - 1 > start && !lines[end - 1].trim()) end--
      if (end - start >= 5) {
        folds.push({
          start: start + 1,
          end,
          label: `${end - start} 行导入`,
          kind: 'import'
        })
      }
      start = -1
    }
  }
  return folds
}

export function computeFolds(code: string, language: string): CodeFold[] {
  const lines = code.split('\n')
  if (lines.length < 3) return []
  const scanned = scanLines(lines, language)

  let folds: CodeFold[]
  if (INDENT_LIKE.has(language)) folds = indentFolds(lines, scanned)
  else if (C_LIKE.has(language)) folds = braceFolds(lines, scanned)
  else return []

  // 去掉与更外层完全相同的重复段，并按起点排序
  const seen = new Set<string>()
  const unique: CodeFold[] = []
  for (const fold of folds) {
    const key = `${fold.start}:${fold.end}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(fold)
  }
  return [...importFolds(lines), ...unique].sort((a, b) => a.start - b.start || b.end - a.end)
}

export function isFoldable(language: string): boolean {
  return C_LIKE.has(language) || INDENT_LIKE.has(language)
}
