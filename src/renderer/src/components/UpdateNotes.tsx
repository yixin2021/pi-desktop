import { useState, type ReactElement } from 'react'
import { Markdown } from './Markdown'
import { Icon } from './Icon'

/** GitHub Release 的 notes 可能是 Markdown，也可能是纯文本，先统一成可读标题 */
function titleOf(notes: string): string {
  const heading = notes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => /^#{1,3}\s+/.test(line))
  if (heading) return heading.replace(/^#{1,3}\s+/, '')
  const first = notes.replace(/\s+/g, ' ').trim()
  return first.length > 48 ? `${first.slice(0, 48)}…` : first
}

export function UpdateNotes({ notes, compact = false }: { notes?: string; compact?: boolean }): ReactElement | null {
  const [expanded, setExpanded] = useState(false)
  const content = notes?.trim()
  if (!content) return null

  return (
    <div className={`update-notes ${compact ? 'is-compact' : ''} ${expanded ? 'is-expanded' : ''}`}>
      <button className="update-notes-head" type="button" onClick={() => setExpanded(!expanded)}>
        <Icon name="file" size={12} />
        <span>版本更新内容</span>
        <span className="update-notes-title">{titleOf(content)}</span>
        <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={12} />
      </button>
      {expanded ? (
        <div className="update-notes-body">
          <Markdown text={content} />
        </div>
      ) : null}
    </div>
  )
}
