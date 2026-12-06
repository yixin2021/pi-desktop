import { useEffect, useRef, useState, type FormEvent, type ReactElement } from 'react'
import type { BrowserState } from '../../../shared/protocol'
import { Icon } from './Icon'

const EMPTY_STATE: BrowserState = {
  url: '',
  title: '',
  loading: false,
  canGoBack: false,
  canGoForward: false
}

interface BrowserPanelProps {
  visible: boolean
  /** 设置、工具弹窗或命令面板打开时，原生浏览器视图必须让位 */
  blocked?: boolean
}

/**
 * 内置浏览器面板。
 * 页面本身由主进程的 WebContentsView 渲染，这里只负责工具栏和给原生视图定位。
 */
export function BrowserPanel({ visible, blocked = false }: BrowserPanelProps): ReactElement {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const addressFocusedRef = useRef(false)
  const [state, setState] = useState<BrowserState>(EMPTY_STATE)
  const [address, setAddress] = useState('')

  const hasPage = state.url.length > 0
  const shouldShow = visible && !blocked && hasPage

  useEffect(() => {
    let disposed = false
    void window.pi.browserGetState().then((next) => {
      if (disposed) return
      setState(next)
      setAddress(next.url)
    })
    const off = window.pi.onBrowserState((next) => {
      if (disposed) return
      setState(next)
      if (!addressFocusedRef.current) setAddress(next.url)
    })
    return () => {
      disposed = true
      off()
    }
  }, [])

  // 组件卸载（切标签、关面板）时隐藏原生视图，避免它继续盖住渲染进程内容。
  useEffect(() => () => window.pi.browserLayout({ visible: false }), [])

  useEffect(() => {
    const host = hostRef.current
    if (!shouldShow || !host) {
      window.pi.browserLayout({ visible: false })
      return
    }

    let frame = 0
    const send = (): void => {
      frame = 0
      const rect = host.getBoundingClientRect()
      if (rect.width < 2 || rect.height < 2) {
        window.pi.browserLayout({ visible: false })
        return
      }
      window.pi.browserLayout({
        visible: true,
        bounds: {
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        }
      })
    }
    const schedule = (): void => {
      if (frame) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(send)
    }

    schedule()
    const observer = new ResizeObserver(schedule)
    observer.observe(host)
    window.addEventListener('resize', schedule)
    return () => {
      if (frame) cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [shouldShow, state.error])

  const navigate = (): void => {
    const value = address.trim()
    if (!value) return
    void window.pi.browserNavigate(value)
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    navigate()
  }

  return (
    <div className="browser-panel" aria-label={state.title || '内置浏览器'}>
      <div className="browser-toolbar">
        <button
          className="icon-button"
          type="button"
          title="后退"
          disabled={!state.canGoBack}
          onClick={() => void window.pi.browserAction('back')}
        >
          <Icon name="chevron-left" size={14} />
        </button>
        <button
          className="icon-button"
          type="button"
          title="前进"
          disabled={!state.canGoForward}
          onClick={() => void window.pi.browserAction('forward')}
        >
          <Icon name="chevron-right" size={14} />
        </button>
        <button
          className="icon-button"
          type="button"
          title={state.loading ? '停止加载' : '重新加载'}
          disabled={!state.url && !state.loading}
          onClick={() => void window.pi.browserAction(state.loading ? 'stop' : 'reload')}
        >
          <Icon name={state.loading ? 'x' : 'refresh'} size={14} />
        </button>
        <form className="browser-address" onSubmit={submit}>
          <Icon name="globe" size={13} />
          <input
            value={address}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="输入网址"
            aria-label="网址"
            enterKeyHint="go"
            onFocus={(event) => {
              addressFocusedRef.current = true
              event.currentTarget.select()
            }}
            onBlur={() => {
              addressFocusedRef.current = false
            }}
            onChange={(event) => setAddress(event.target.value)}
            onKeyDown={(event) => {
              // Chromium 对没有提交按钮的表单不会稳定触发隐式提交，回车需要显式处理。
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
              event.preventDefault()
              navigate()
            }}
          />
          {state.loading ? <span className="spinner" /> : null}
        </form>
        <button
          className="icon-button"
          type="button"
          title="在系统浏览器打开"
          disabled={!state.url}
          onClick={() => void window.pi.openExternal(state.url)}
        >
          <Icon name="external" size={14} />
        </button>
      </div>
      {state.error ? <div className="browser-error">{state.error}</div> : null}
      {hasPage ? (
        <div ref={hostRef} className="browser-surface" />
      ) : (
        <div className="browser-empty">
          <Icon name="globe" size={26} />
          <p>内置浏览器</p>
          <span>在地址栏输入网址，或点击对话中的链接</span>
        </div>
      )}
    </div>
  )
}
