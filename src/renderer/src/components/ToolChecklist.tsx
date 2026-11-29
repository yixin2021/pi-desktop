import { useMemo, type ReactElement } from 'react'
import type { ToolInfo } from '../../../shared/protocol'

const ORDER: Array<{ key: ToolInfo['source']; label: string }> = [
  { key: 'builtin', label: '内置' },
  { key: 'subagent', label: '子代理' },
  { key: 'mcp', label: 'MCP' },
  { key: 'extension', label: '扩展' },
  { key: 'other', label: '其他' }
]

export function ToolChecklist({
  tools,
  selected,
  onChange
}: {
  tools: ToolInfo[]
  selected: string[]
  onChange: (next: string[]) => void
}): ReactElement {
  const groups = useMemo(() => {
    const map = new Map<ToolInfo['source'], ToolInfo[]>()
    for (const tool of tools) {
      map.set(tool.source, [...(map.get(tool.source) ?? []), tool])
    }
    return ORDER.filter((entry) => map.get(entry.key)?.length).map((entry) => ({
      ...entry,
      tools: map.get(entry.key) ?? []
    }))
  }, [tools])

  const toggle = (name: string): void => {
    onChange(selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name])
  }

  return (
    <div className="tool-checklist">
      {groups.map((group) => (
        <div className="tool-group" key={group.key}>
          <div className="tool-group-head">
            <span>{group.label}</span>
            <span className="tool-group-count">{group.tools.length}</span>
          </div>
          {group.tools.map((tool) => (
            <label className="tool-item" key={tool.name} title={tool.description}>
              <input
                type="checkbox"
                checked={selected.includes(tool.name)}
                onChange={() => toggle(tool.name)}
              />
              <span className="tool-item-name mono">{tool.name}</span>
              <span className="tool-item-desc">{tool.description}</span>
            </label>
          ))}
        </div>
      ))}
      {groups.length === 0 ? <div className="settings-muted">当前会话还没有可用工具</div> : null}
    </div>
  )
}
