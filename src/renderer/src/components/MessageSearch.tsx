import { useEffect, useMemo, useRef, useState, type ReactElement, type RefObject } from 'react'
import type { UiItem } from '../../../shared/protocol'

interface Hit {
  id: string
  snippet: string
}

function textOf(item: UiItem): string {
  if (item.kind === 'user' || item.kind === 'assistant' || item.kind === 'notice') return item.text
  if (item.kind === 'tool') return `${item.toolName} ${JSON.stringify(item.args ?? {})} ${item.output ?? ''}`
  return ''
}

function snippetOf(text: string, query: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  const index = flat.toLowerCase().indexOf(query.toLowerCase())
  if (index < 0) return flat.slice(0, 100)
  const start = Math.max(0, index - 30)
  const end = Math.min(flat.length, index + query.length + 60)
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`
}

function anchorOf(id: string): string {
  return `.msg-anchor[data-item-id="${CSS.escape(id)}"]`
}

/** 当前会话内查找：覆盖用户、助手、工具输出和提示消息 */
export function MessageSearch({
  messages,
  scrollRef,
  open,
  onClose
}: {
  messages: UiItem[]
  scrollRef: RefObject<HTMLDivElement | null>
  open: boolean
  onClose: () => void
}): ReactElement | null {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const hits = useMemo<Hit[]>(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return []
    const result: Hit[] = []
    for (const item of messages) {
      const text = textOf(item)
      if (!text.toLowerCase().includes(needle)) continue
      result.push({ id: item.id, snippet: snippetOf(text, needle) })
    }
    return result.slice(0, 200)
  }, [messages, query])

  useEffect(() => {
    if (open) {
      setQuery('')
      setActive(0)
      window.setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [open])

  useEffect(() => {
    setActive(0)
  }, [query])

  const jumpTo = (index: number): void => {
    const hit = hits[index]
    if (!hit) return
    const scroller = scrollRef.current
    const el = scroller?.querySelector<HTMLElement>(anchorOf(hit.id))
    if (!scroller || !el) return
    const top = Math.max(
      0,
      el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 12
    )
    setActive(index)
    scroller.scrollTo({ top, behavior: 'smooth' })
    el.classList.add('is-located')
    window.setTimeout(() => el.classList.remove('is-located'), 1600)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key === 'Enter' && hits.length > 0) {
        event.preventDefault()
        const step = event.shiftKey ? -1 : 1
        jumpTo((active + step + hits.length) % hits.length)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, hits, active, onClose])

  if (!open) return null

  return (
    <div className="message-search" role="search">
      <div className="message-search-head">
        <input
          ref={inputRef}
          value={query}
          placeholder="在当前会话中查找"
          onChange={(event) => setQuery(event.target.value)}
        />
        <span className="message-search-count">
          {query.trim() ? hits.length ? `${active + 1}/${hits.length}` : '无结果' : ''}
        </span>
        <button type="button" title="关闭" onClick={onClose}>
          ×
        </button>
      </div>
      {hits.length > 0 ? (
        <div className="message-search-results">
          {hits.map((hit, index) => (
            <button
              key={hit.id}
              className={index === active ? 'is-active' : ''}
              type="button"
              onClick={() => jumpTo(index)}
            >
              {hit.snippet}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
