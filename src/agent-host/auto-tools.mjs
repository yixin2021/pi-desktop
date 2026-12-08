/**
 * 自动模式的元工具：find_tools 负责按能力搜索，use_tools 负责激活。
 *
 * 这个文件同时有两种用法：
 * 1. 作为 pi 扩展被加载（默认导出扩展工厂），这样主会话和子代理都能拿到同一套工具；
 * 2. 主进程 import `createAutoToolDefinitions`，作为 customTools 注册。
 */
import { Type } from 'typebox'
import { readFileSync } from 'node:fs'

/** 桌面端语言：工具结果会原样渲染到界面，需要按语言输出 */
function isEnglish() {
  try {
    const path = process.env.PI_HARNESS_SETTINGS ?? process.env.PI_DESKTOP_SETTINGS
    if (!path) return false
    return JSON.parse(readFileSync(path, 'utf8')).locale === 'en'
  } catch {
    return false
  }
}

const t = (zh, english) => (isEnglish() ? english : zh)

/** 中文查询补一组英文同义词，用中文搜也能命中英文工具描述 */
const TOOL_QUERY_ALIASES = [
  ['浏览器', 'browser'],
  ['网页', 'web fetch url http'],
  ['联网', 'web fetch network'],
  ['搜索', 'search grep find'],
  ['记忆', 'memory'],
  ['文件', 'file read write edit'],
  ['目录', 'directory folder ls'],
  ['子代理', 'subagent'],
  ['电脑', 'computer'],
  ['桌面', 'computer desktop'],
  ['点击', 'click'],
  ['截图', 'screenshot'],
  ['键盘', 'keyboard type press'],
  ['命令', 'bash shell command'],
  ['终端', 'bash terminal shell'],
  ['代码', 'code symbol ast'],
  ['诊断', 'diagnostic lens'],
  ['图片', 'image photo'],
  ['表格', 'sheet table']
]

const BUILTIN_NAMES = new Set(['read', 'bash', 'edit', 'write', 'grep', 'find', 'ls', 'powershell'])
const SOURCE_LABELS = {
  builtin: ['内置', 'builtin'],
  subagent: ['子代理', 'subagent'],
  mcp: ['MCP', 'MCP'],
  extension: ['扩展', 'extension']
}

const sourceLabel = (source) => SOURCE_LABELS[source]?.[isEnglish() ? 1 : 0] ?? source

function classify(name) {
  if (String(name).startsWith('mcp__')) return 'mcp'
  if (/subagent|agent|delegate|crew|team|task/i.test(name)) return 'subagent'
  if (BUILTIN_NAMES.has(name)) return 'builtin'
  return 'extension'
}

function searchTerms(query) {
  const text = String(query ?? '').toLowerCase()
  const terms = new Set(text.split(/[^a-z0-9]+/).filter(Boolean))
  for (const [cn, en] of TOOL_QUERY_ALIASES) {
    if (!text.includes(cn)) continue
    for (const word of en.split(' ')) if (word) terms.add(word)
  }
  return [...terms]
}

function summaryLine(text, limit = 140) {
  const line = String(text ?? '').replace(/\s+/g, ' ').trim()
  return line.length > limit ? `${line.slice(0, limit - 1)}…` : line
}

function textResult(text) {
  return { content: [{ type: 'text', text }] }
}

/**
 * @param {{
 *   getAllTools: () => Array<{ name: string, description?: string }>,
 *   getActiveTools: () => string[],
 *   setActiveTools: (names: string[]) => void,
 *   onChange?: (active: string[]) => void,
 *   metaTools?: string[]
 * }} api
 */
export function createAutoToolDefinitions(api) {
  const metaTools = new Set(api.metaTools ?? ['find_tools', 'use_tools'])

  const rank = (query, limit) => {
    const raw = String(query ?? '').trim()
    if (!raw) return []
    const q = raw.toLowerCase()
    const terms = searchTerms(raw)
    const active = new Set(api.getActiveTools())
    const tools = api.getAllTools().filter((tool) => !metaTools.has(tool.name))
    const scored = []
    for (const tool of tools) {
      const name = tool.name.toLowerCase()
      const local = name.split('_').pop() ?? name
      const hay = `${name} ${tool.description ?? ''}`.toLowerCase()
      let score = 0
      if (name === q || local === q) score += 400
      else if (name.includes(q)) score += 160
      if (hay.includes(q)) score += 40
      for (const term of terms) {
        if (term === name || term === local) score += 120
        else if (name.includes(term)) score += 45
        if (hay.includes(term)) score += 8
      }
      if (score > 0) {
        scored.push({
          name: tool.name,
          description: tool.description ?? '',
          score,
          active: active.has(tool.name)
        })
      }
    }
    scored.sort((a, b) => b.score - a.score || a.name.length - b.name.length)
    return scored.slice(0, limit)
  }

  const findTools = {
    name: 'find_tools',
    label: 'find_tools',
    description:
      'Search the tools this session has not loaded yet. Pass a short capability query, then activate the returned names with use_tools before calling them.',
    promptSnippet: 'Search not-yet-loaded tools by capability, then activate them with use_tools',
    promptGuidelines: [
      'This session runs in automatic tool mode: only a few core tools are mounted at first.',
      'When you need a capability that is not in your current tool list, call find_tools with short English keywords, then call use_tools with the exact names it returns. Activated tools are available from your next model call.',
      'Never assume a tool name. If find_tools finds nothing, try other keywords, or tell the user the capability is missing.'
    ],
    parameters: Type.Object({
      query: Type.String({ description: 'Capability keywords, e.g. browser, memory, git, screenshot' }),
      limit: Type.Optional(Type.Number({ description: 'Max results, default 10' }))
    }),
    defaultActive: false,
    async execute(_toolCallId, { query, limit }) {
      const max = Number.isFinite(limit) ? Math.min(Math.max(Math.trunc(limit), 1), 20) : 10
      const matches = rank(query, max)
      const already = matches.filter((item) => item.active)
      const available = matches.filter((item) => !item.active)
      const keyword = String(query ?? '').trim()
      if (matches.length === 0) {
        const counts = new Map()
        for (const tool of api.getAllTools()) {
          if (metaTools.has(tool.name)) continue
          const source = classify(tool.name)
          counts.set(source, (counts.get(source) ?? 0) + 1)
        }
        const summary = [...counts.entries()]
          .map(([source, count]) => `${sourceLabel(source)} ${count}`)
          .join(' · ')
        return textResult(
          t(
            `没有匹配「${keyword}」的工具。换个关键词再搜；当前工具分类：${summary}`,
            `No tools match "${keyword}". Try other keywords; current tool groups: ${summary}`
          )
        )
      }
      const lines = []
      if (already.length > 0)
        lines.push(
          t(
            `已启用：${already.map((item) => item.name).join(', ')}`,
            `Already enabled: ${already.map((item) => item.name).join(', ')}`
          )
        )
      if (available.length > 0) {
        lines.push(
          t('可启用（先用 use_tools 激活，再调用）：', 'Available (activate with use_tools, then call):')
        )
        for (const item of available) lines.push(`- ${item.name} — ${summaryLine(item.description)}`)
      } else {
        lines.push(t('没有更多未启用的匹配工具。', 'No other matching tools are left to enable.'))
      }
      return textResult(lines.join('\n'))
    }
  }

  const useTools = {
    name: 'use_tools',
    label: 'use_tools',
    description:
      'Activate tools found with find_tools. Activated tools become callable from the next model call; activation only adds tools and never removes active ones.',
    promptSnippet: 'Activate tools returned by find_tools',
    promptGuidelines: [
      'Pass exact tool names returned by find_tools.',
      'Activation takes effect on your next model call, so call the tool after use_tools returns.'
    ],
    parameters: Type.Object({
      names: Type.Union([
        Type.Array(Type.String(), { description: 'Exact tool names to activate' }),
        Type.String({ description: 'Comma separated exact tool names' })
      ])
    }),
    defaultActive: false,
    async execute(_toolCallId, { names }) {
      const list = Array.isArray(names) ? names : String(names ?? '').split(/[,，\s]+/)
      const requested = [...new Set(list.map((name) => String(name).trim()).filter(Boolean))]
      if (requested.length === 0) throw new Error(t('names 不能为空', 'names cannot be empty'))
      const known = new Set(api.getAllTools().map((tool) => tool.name))
      const unknown = requested.filter((name) => !known.has(name))
      const knownNames = requested.filter((name) => known.has(name))
      const before = api.getActiveTools()
      if (knownNames.length > 0) api.setActiveTools([...before, ...knownNames])
      const after = api.getActiveTools()
      const added = knownNames.filter((name) => after.includes(name) && !before.includes(name))
      const already = knownNames.filter((name) => before.includes(name))
      const notDeclared = knownNames.filter((name) => !after.includes(name))
      api.onChange?.(after)
      const lines = []
      if (added.length > 0)
        lines.push(
          t(
            `已激活：${added.join(', ')}（从下一次模型调用开始可用）`,
            `Activated: ${added.join(', ')} (available from the next model call)`
          )
        )
      if (already.length > 0)
        lines.push(t(`本来已启用：${already.join(', ')}`, `Already enabled: ${already.join(', ')}`))
      if (notDeclared.length > 0)
        lines.push(t(`无法启用：${notDeclared.join(', ')}`, `Could not enable: ${notDeclared.join(', ')}`))
      if (unknown.length > 0)
        lines.push(
          t(
            `没有这个工具：${unknown.join(', ')}（先用 find_tools 搜索确切名字）`,
            `No such tool: ${unknown.join(', ')} (search for the exact name with find_tools first)`
          )
        )
      return textResult(lines.join('\n') || t('没有变化', 'No changes'))
    }
  }

  return [findTools, useTools]
}

/** pi 扩展入口：注册两个默认不激活的元工具 */
export default function autoToolsExtension(pi) {
  for (const tool of createAutoToolDefinitions({
    getAllTools: () => pi.getAllTools(),
    getActiveTools: () => pi.getActiveTools(),
    setActiveTools: (names) => pi.setActiveTools(names)
  })) {
    pi.registerTool({ ...tool, defaultActive: false })
  }
}
