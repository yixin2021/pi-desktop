import { useEffect, useState, type ReactElement } from 'react'
import { useAppStore } from '../store/app-store'
import { Icon } from './Icon'

export function SelectionQuote(): ReactElement | null {
  const quoteText = useAppStore((state) => state.quoteText)
  const [state, setState] = useState<{ x: number; y: number; text: string } | null>(null)

  useEffect(() => {
    const clear = (): void => setState(null)
    const update = (): void => {
      const selection = window.getSelection()
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
        clear()
        return
      }
      const text = selection.toString().trim()
      if (!text) {
        clear()
        return
      }
      const range = selection.getRangeAt(0)
      const node = range.commonAncestorContainer
      const element =
        node.nodeType === Node.ELEMENT_NODE ? (node as Element) : (node.parentElement as Element | null)
      if (!element?.closest('.chat-column') || element.closest('.composer')) {
        clear()
        return
      }
      const rect = range.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) {
        clear()
        return
      }
      setState({ x: rect.left + rect.width / 2, y: rect.top, text })
    }

    const onUp = (event: MouseEvent): void => {
      if ((event.target as Element)?.closest?.('.selection-quote')) return
      window.setTimeout(update, 0)
    }
    const onDown = (event: MouseEvent): void => {
      if ((event.target as Element)?.closest?.('.selection-quote')) return
      clear()
    }
    const onScroll = (): void => clear()
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') clear()
    }
    document.addEventListener('mouseup', onUp)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('scroll', onScroll, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mouseup', onUp)
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('scroll', onScroll, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  if (!state) return null

  return (
    <div
      className="selection-quote"
      style={{
        left: Math.max(16, Math.min(state.x, window.innerWidth - 16)),
        top: Math.max(48, state.y - 8)
      }}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          quoteText(state.text)
          setState(null)
          window.getSelection()?.removeAllRanges()
        }}
      >
        <Icon name="quote" size={12} />
        引用到对话
      </button>
    </div>
  )
}
