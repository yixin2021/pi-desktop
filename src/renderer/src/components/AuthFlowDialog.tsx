import { useEffect, useRef, useState, type ReactElement } from 'react'
import { useAppStore } from '../store/app-store'
import { Icon } from './Icon'




/** 这个选项走「复制授权码」而不是本地回调端口 */
function isHeadlessOption(label: string): boolean {
  const text = label.toLowerCase()
  return text.includes('headless') || text.includes('copy code')
}

/**
 * 从非回环地址访问时，OAuth 的本地回调端口在访客机器上根本不存在，
 * 浏览器登录必然卡住；这时该优先推荐复制授权码的方式。
 */
function remoteCallbackBroken(): boolean {
  const host = window.location.hostname
  return window.pi.runtime === 'web' && !(host === 'localhost' || host === '127.0.0.1' || host === '::1')
}

/**
 * 授权回调固定落在服务端机器的回环地址上。从别的设备访问网页时，
 * 那个地址在访客的浏览器里指向他自己，页面打不开、回调也回不来，
 * 只能靠用户把回调 URL 复制回来。
 */
function callbackUnreachable(authorizeUrl: string): boolean {
  try {
    const host = new URL(authorizeUrl).searchParams.get('redirect_uri')
    if (!host) return false
    const target = new URL(host).hostname
    const loopback = target === 'localhost' || target === '127.0.0.1' || target === '::1'
    if (!loopback) return false
    // 访问页面的主机也不是回环地址时，回调就落不到同一个地方
    const pageHost = window.location.hostname
    return !(pageHost === 'localhost' || pageHost === '127.0.0.1')
  } catch {
    return false
  }
}

/** SDK 只给出选项标题，补一句「这个选项适合什么情况」，避免用户靠猜 */
function methodHint(label: string): string {
  const text = label.toLowerCase()
  if (text.includes('headless') || text.includes('copy code')) {
    return '没有图形界面时用：复制授权码手动完成'
  }
  if (text.includes('browser')) return '在当前浏览器里完成授权，最省事'
  if (text.includes('device')) return '在另一台设备上输入验证码'
  return ''
}

/** /login 与 MCP OAuth 的交互流程，包括选择、输入、授权链接和设备码。 */
export function AuthFlowDialog(): ReactElement | null {
  const flow = useAppStore((state) => state.authFlow)
  const respond = useAppStore((state) => state.respondAuthPrompt)
  const cancel = useAppStore((state) => state.cancelAuth)
  const dismiss = useAppStore((state) => state.dismissAuthFlow)
  const [value, setValue] = useState('')
  const openedUrl = useRef<string | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const prompt = flow?.prompt
  const event = flow?.event
  const finished = flow?.phase === 'success' || flow?.phase === 'error' || flow?.phase === 'cancelled'
  const webRuntime = window.pi.runtime === 'web'

  useEffect(() => {
    openedUrl.current = null
  }, [flow?.id])

  useEffect(() => {
    setValue('')
    if (!prompt) return
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30)
    return () => window.clearTimeout(timer)
  }, [prompt?.id])

  useEffect(() => {
    if (event?.type !== 'auth_url' || !event.url) return
    // 浏览器会把异步 window.open 当成弹窗拦截；网页端保留带 href 的明确链接。
    if (webRuntime) return
    if (openedUrl.current === event.url) return
    openedUrl.current = event.url
    void window.pi.openExternal(event.url)
  }, [event?.type, event?.url, webRuntime])

  useEffect(() => {
    if (!flow) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (finished) dismiss()
      else cancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [flow, finished, cancel, dismiss])

  if (!flow) return null

  /** 文本/密钥输入必须非空：空值提交会被当成有效凭据写进 auth.json */
  const needsValue = prompt !== undefined && prompt.type !== 'select'
  const canSubmit = !needsValue || value.trim().length > 0

  const submit = (): void => {
    if (!prompt) return
    if (!canSubmit) return
    respond(value)
  }

  const copyCode = (): void => {
    if (!event?.userCode) return
    void navigator.clipboard?.writeText(event.userCode).catch(() => {})
  }

  return (
    <div
      className="modal-overlay extension-prompt-overlay"
      onMouseDown={(mouseEvent) => {
        if (mouseEvent.target !== mouseEvent.currentTarget) return
        if (finished) dismiss()
        else cancel()
      }}
    >
      <div className="modal extension-prompt auth-flow" role="dialog" aria-modal="true" aria-label={flow.label}>
        <header className="modal-head">
          <span className="modal-title">
            {flow.kind === 'mcp' ? 'MCP 登录' : '供应商登录'} · {flow.label}
          </span>
          <button
            className="icon-button"
            type="button"
            title="关闭"
            onClick={() => (finished ? dismiss() : cancel())}
          >
            <Icon name="x" size={15} />
          </button>
        </header>

        <p className="modal-sub extension-prompt-message">
          {flow.kind === 'mcp'
            ? '在浏览器里完成授权后，这里会自动继续。'
            : '凭据会保存到 pi 的 auth.json，不会写入项目配置。'}
        </p>

        {event ? (
          <div className="auth-flow-event">
            {event.type === 'auth_url' && event.url ? (
              <>
                <p>{event.instructions || '浏览器没有自动打开时，点击下面的按钮继续。'}</p>
                <div className="auth-flow-actions">
                  <a
                    className="settings-button auth-flow-link"
                    href={event.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    打开授权页面
                  </a>
                  <button
                    className="settings-ghost"
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(event.url!).catch(() => {})}
                  >
                    复制授权链接
                  </button>
                </div>
                {/* 远程访问时回调打不到这台机器，必须把「要复制什么」说清楚 */}
                {webRuntime && callbackUnreachable(event.url) ? (
                  <p className="auth-flow-hint">
                    授权完成后浏览器会跳到本机的回调地址；如果打不开，请把地址栏里的完整 URL 复制回来粘贴到下面。
                  </p>
                ) : null}
              </>
            ) : null}
            {event.type === 'device_code' ? (
              <>
                <p>在浏览器里输入下面的设备码：</p>
                <div className="auth-flow-device">
                  <code>{event.userCode}</code>
                  <button className="settings-ghost" type="button" onClick={copyCode}>
                    复制
                  </button>
                </div>
                {event.verificationUri ? (
                  <a
                    className="settings-button auth-flow-link"
                    href={event.verificationUri}
                    target="_blank"
                    rel="noreferrer"
                  >
                    打开授权页面
                  </a>
                ) : null}
              </>
            ) : null}
            {event.type === 'info' ? (
              <>
                <p>{event.message}</p>
                {event.links?.map((link, index) => (
                  <a
                    key={`${link.url}-${index}`}
                    className="settings-ghost auth-flow-link"
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {link.label || link.url}
                  </a>
                ))}
              </>
            ) : null}
            {event.type === 'progress' ? <p>{event.message}</p> : null}
          </div>
        ) : null}

        {prompt ? (
          <div className="auth-flow-prompt">
            {prompt.message ? <p className="auth-flow-question">{prompt.message}</p> : null}
            {prompt.type === 'select' ? (
              <div className="auth-method-list">
                {(prompt.options ?? []).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`auth-method ${
                      isHeadlessOption(option.label) && remoteCallbackBroken() ? 'is-recommended' : ''
                    }`}
                    onClick={() => respond(option.id)}
                  >
                    <span className="auth-method-main">
                      <span className="auth-method-label">
                        {option.label}
                        {isHeadlessOption(option.label) && remoteCallbackBroken() ? (
                          <span className="tag is-accent">推荐</span>
                        ) : null}
                      </span>
                      <span className="auth-method-desc">
                        {option.description ?? methodHint(option.label)}
                      </span>
                    </span>
                    <Icon name="chevron-right" size={12} />
                  </button>
                ))}
              </div>
            ) : (
              <input
                ref={inputRef}
                className="settings-input is-wide"
                type={prompt.type === 'secret' ? 'password' : 'text'}
                placeholder={prompt.placeholder || '粘贴密钥后按 Enter'}
                value={value}
                onChange={(changeEvent) => setValue(changeEvent.target.value)}
                onKeyDown={(keyEvent) => {
                  if (keyEvent.key === 'Enter') {
                    keyEvent.preventDefault()
                    submit()
                  }
                }}
              />
            )}
          </div>
        ) : null}

        {flow.phase === 'running' && !prompt ? (
          <div className="auth-flow-progress">
            <span className="spinner" />
            正在等待授权…
          </div>
        ) : null}
        {flow.phase === 'success' ? <div className="auth-flow-success">已登录，模型与工具会自动刷新。</div> : null}
        {flow.phase === 'error' ? <div className="settings-warnings">{flow.error || '登录失败'}</div> : null}
        {flow.phase === 'cancelled' ? <div className="settings-muted">已取消登录。</div> : null}
        {/* 取消是用户的明确意图，不该再要求他点一次“完成”才关掉 */}
        <CancelAutoClose phase={flow.phase} onClose={dismiss} />

        <footer className="modal-foot">
          {finished ? (
            <button className="settings-button" type="button" onClick={dismiss}>
              完成
            </button>
          ) : (
            <>
              <button className="settings-ghost" type="button" onClick={cancel}>
                取消
              </button>
              {prompt && prompt.type !== 'select' ? (
                <button
                  className="settings-button is-primary"
                  type="button"
                  disabled={!canSubmit}
                  title={canSubmit ? undefined : '请先填写内容'}
                  onClick={submit}
                >
                  继续
                </button>
              ) : null}
            </>
          )}
        </footer>
      </div>
    </div>
  )
}


/** 取消后自动收起：用户已经表达了意图，再让点一次“完成”是多余的 */
function CancelAutoClose({ phase, onClose }: { phase?: string; onClose: () => void }): ReactElement | null {
  const done = useRef(false)
  useEffect(() => {
    if (phase !== 'cancelled' || done.current) return
    done.current = true
    const timer = window.setTimeout(() => onClose(), 600)
    return () => window.clearTimeout(timer)
  }, [phase, onClose])
  return null
}

/** 分享结果：展示可访问的链接，并提供复制与打开按钮。 */
export function ShareResultDialog(): ReactElement | null {
  const result = useAppStore((state) => state.shareResult)
  const dismiss = useAppStore((state) => state.dismissShareResult)
  if (!result) return null
  return (
    <div className="modal-overlay extension-prompt-overlay" onMouseDown={(event) => event.target === event.currentTarget && dismiss()}>
      <div className="modal extension-prompt auth-flow" role="dialog" aria-modal="true" aria-label="分享会话">
        <header className="modal-head">
          <span className="modal-title">分享会话</span>
          <button className="icon-button" type="button" title="关闭" onClick={dismiss}>
            <Icon name="x" size={15} />
          </button>
        </header>
        {result.ok && result.url ? (
          <>
            <p className="modal-sub extension-prompt-message">
              {result.destination === 'radius' ? '已上传到 Radius。' : '已创建私有 Gist。'}
            </p>
            <input className="settings-input is-wide mono" readOnly value={result.url} onFocus={(event) => event.target.select()} />
            <div className="settings-actions">
              <button
                className="settings-ghost"
                type="button"
                onClick={() => void navigator.clipboard?.writeText(result.url!).catch(() => {})}
              >
                复制链接
              </button>
              <button className="settings-button" type="button" onClick={() => void window.pi.openExternal(result.url!)}>
                在浏览器打开
              </button>
            </div>
          </>
        ) : (
          <div className="settings-warnings">{result.error || '分享失败'}</div>
        )}
        <footer className="modal-foot">
          <button className="settings-button" type="button" onClick={dismiss}>
            关闭
          </button>
        </footer>
      </div>
    </div>
  )
}
