import { useEffect, useRef, useState, type ReactElement, type RefObject } from 'react'
import { useAppStore } from '../store/app-store'
import { Icon } from './Icon'

/**
 * 扩展通过 ctx.ui 发起的交互请求。
 * 渲染端只实现 select / confirm / input / editor 四种内建对话框；
 * custom TUI 组件暂不支持，扩展会收到 undefined。
 */
export function ExtensionPrompt(): ReactElement | null {
  const request = useAppStore((state) => state.extensionUi)
  const respond = useAppStore((state) => state.respondExtensionUi)
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null)

  useEffect(() => {
    setValue(request?.defaultValue ?? '')
    if (!request) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30)
    return () => window.clearTimeout(timer)
  }, [request?.id])

  useEffect(() => {
    if (!request) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        respond(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [request, respond])

  if (!request) return null

  const submit = (): void => {
    if (request.kind === 'editor' || request.kind === 'input') {
      const text = value.trim()
      if (request.kind === 'input' && !text) return
      respond(text)
      return
    }
    if (request.kind === 'confirm') {
      respond(true)
      return
    }
    respond(null)
  }

  return (
    <div
      className="modal-overlay extension-prompt-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) respond(null)
      }}
    >
      <div className="modal extension-prompt" role="dialog" aria-modal="true" aria-label={request.title}>
        <header className="modal-head">
          <span className="modal-title">{request.title}</span>
          <button className="icon-button" type="button" title="关闭" onClick={() => respond(null)}>
            <Icon name="x" size={15} />
          </button>
        </header>
        {request.message ? <p className="modal-sub extension-prompt-message">{request.message}</p> : null}

        {request.kind === 'select' ? (
          <div className="extension-prompt-options">
            {(request.options ?? []).map((option) => (
              <button
                key={option}
                type="button"
                className="settings-ghost extension-prompt-option"
                onClick={() => respond(option)}
              >
                {option}
              </button>
            ))}
            {(request.options ?? []).length === 0 ? (
              <div className="settings-muted">没有可选项</div>
            ) : null}
          </div>
        ) : null}

        {request.kind === 'input' ? (
          <input
            ref={inputRef as RefObject<HTMLInputElement>}
            className="settings-input is-wide"
            type={request.secret ? 'password' : 'text'}
            placeholder={request.placeholder}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                submit()
              }
            }}
          />
        ) : null}

        {request.kind === 'editor' ? (
          <textarea
            ref={inputRef as RefObject<HTMLTextAreaElement>}
            className="settings-input extension-prompt-editor"
            placeholder={request.placeholder}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                submit()
              }
            }}
          />
        ) : null}

        <footer className="modal-foot">
          <button className="settings-ghost" type="button" onClick={() => respond(null)}>
            取消
          </button>
          <button className="settings-button" type="button" onClick={submit}>
            {request.kind === 'confirm' ? '确认' : '确定'}
          </button>
        </footer>
      </div>
    </div>
  )
}
