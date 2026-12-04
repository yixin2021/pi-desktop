import { useEffect, useMemo, useRef, useState, type ReactElement, type RefObject } from 'react'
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
  /** 每个锚点相对滚动容器的位置；消息只在变化时重算，滚动时不再逐个测量 */
  const offsetsRef = useRef<Map<string, number>>(new Map())
  const frameRef = useRef(0)
  const measureFrame = useRef(0)

  // 消息变化后重算一次锚点位置。长会话里滚动只查这张表，避免每帧 O(n) 的 DOM 测量
  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller || turns.length === 0) return
    const measure = (): void => {
      if (measureFrame.current) return
      measureFrame.current = window.requestAnimationFrame(() => {
        measureFrame.current = 0
        measureNow()
      })
    }
    const measureNow = (): void => {
      const viewportTop = scroller.getBoundingClientRect().top
      const scrollTop = scroller.scrollTop
      const offsets = new Map<string, number>()
      for (const turn of turns) {
        const el = scroller.querySelector<HTMLElement>(anchorOf(turn.id))
        // 存成相对滚动内容顶部的绝对位置，滚动时直接和 scrollTop 比较
        if (el) offsets.set(turn.id, el.getBoundingClientRect().top - viewportTop + scrollTop)
      }
      offsetsRef.current = offsets
    }
    measureNow()
    // 图片、代码高亮、折叠块会在稍后改变高度，稳定后再补测一次
    const settle = window.setTimeout(measure, 320)
    // 流式输出时内容高度一直在变：合并成 150ms 一次，避免每帧重测所有锚点
    let debounce = 0
    const observer = new ResizeObserver(() => {
      window.clearTimeout(debounce)
      debounce = window.setTimeout(measure, 150)
    })
    observer.observe(scroller)
    // 流式输出时内容高度在变，观察内容容器才能及时更新锚点表
    const content = scroller.firstElementChild
    if (content) observer.observe(content)
    return () => {
      window.clearTimeout(settle)
      window.clearTimeout(debounce)
      if (measureFrame.current) window.cancelAnimationFrame(measureFrame.current)
      measureFrame.current = 0
      observer.disconnect()
    }
  }, [scrollRef, turns])

  // 滚动时把「当前看到的那一轮」标出来：取最后一条已经滚过顶部基准线的
  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller || turns.length === 0) return
    const onScroll = (): void => {
      if (frameRef.current) return
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = 0
        updateActive()
      })
    }
    const updateActive = (): void => {
      const line = scroller.scrollTop + 64
      const offsets = offsetsRef.current
      if (offsets.size === 0) return
      let current = turns[0].id
      for (const turn of turns) {
        const top = offsets.get(turn.id)
        if (top === undefined) continue
        if (top <= line) current = turn.id
        else break
      }
      setActiveId(current)
    }
    updateActive()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current)
      frameRef.current = 0
    }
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
