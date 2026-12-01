import { useEffect, useMemo, useState, type ReactElement, type RefObject } from 'react'
import type { UiItem } from '../../../shared/protocol'
import { Icon } from './Icon'

const PREVIEW_LIMIT = 90

/** 侧栏里每行只放一句，换行和连续空格压平 */
function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (!flat) return '（空消息）'
  return flat.length > PREVIEW_LIMIT ? `${flat.slice(0, PREVIEW_LIMIT)}…` : flat
}

function anchorOf(id: string): string {
  return `.msg-anchor[data-item-id="${CSS.escape(id)}"]`
}

interface RailTurn {
  id: string
  text: string
  reply: string
}

/** 把消息流切成「用户消息 + 其后直到下一条用户消息之前的回复」 */
function splitTurns(messages: UiItem[]): RailTurn[] {
  const turns: RailTurn[] = []
  for (const item of messages) {
    if (item.kind === 'user') {
      turns.push({ id: item.id, text: item.text, reply: '' })
      continue
    }
    if (item.kind === 'assistant') {
      const current = turns[turns.length - 1]
      if (!current) continue
      current.reply = current.reply ? `${current.reply} ${item.text}` : item.text
    }
  }
  return turns
}

/**
 * 对话区左侧的消息导航：列出本会话每一轮用户消息。
 * 收起时是一列序号点，悬停展开成可滚动的消息列表，点一条跳到对应位置。
 */
export function MessageRail({
  messages,
  scrollRef
}: {
  messages: UiItem[]
  scrollRef: RefObject<HTMLDivElement | null>
}): ReactElement | null {
  const turns = useMemo(() => splitTurns(messages), [messages])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  // 滚动时把「当前看到的那一轮」标出来：取最后一条已经滚过顶部基准线的
  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller || turns.length === 0) return
    const onScroll = (): void => {
      const base = scroller.getBoundingClientRect().top + 64
      let current = turns[0].id
      for (const turn of turns) {
        const el = scroller.querySelector<HTMLElement>(anchorOf(turn.id))
        if (!el) continue
        if (el.getBoundingClientRect().top <= base) current = turn.id
      }
      setActiveId(current)
    }
    onScroll()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [scrollRef, turns])

  const jump = (id: string): void => {
    const scroller = scrollRef.current
    const el = scroller?.querySelector<HTMLElement>(anchorOf(id))
    if (!scroller || !el) return
    // 只滚对话区本身：scrollIntoView 会连带滚到其它祖先，窗口被遮挡时还可能不生效
    const top = Math.max(
      0,
      el.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - 12
    )
    setActiveId(id)
    scroller.scrollTo({ top, behavior: 'smooth' })
    // 平滑动画被系统或窗口状态吞掉时兜底，保证一定落到目标位置
    window.setTimeout(() => {
      if (Math.abs(scroller.scrollTop - top) > 8) scroller.scrollTop = top
    }, 700)
  }

  if (turns.length === 0) return null

  return (
    <div
      className={`msg-rail ${open ? 'is-open' : ''}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <div className="msg-rail-head">
        <Icon name="message" size={12} />
        <span>本次会话</span>
        <span className="msg-rail-count">{turns.length}</span>
      </div>
      <div className="msg-rail-list">
        {turns.map((turn, index) => (
          <button
            key={turn.id}
            className={`msg-rail-item ${turn.id === activeId ? 'is-active' : ''}`}
            type="button"
            title={turn.reply.trim() ? `${preview(turn.text)}\n↳ ${preview(turn.reply)}` : preview(turn.text)}
            onClick={() => jump(turn.id)}
          >
            <span className="msg-rail-bar" aria-hidden="true" />
            <span className="msg-rail-index">{index + 1}</span>
            <span className="msg-rail-body">
              <span className="msg-rail-text">{preview(turn.text)}</span>
              {turn.reply.trim() ? <span className="msg-rail-reply">{preview(turn.reply)}</span> : null}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
