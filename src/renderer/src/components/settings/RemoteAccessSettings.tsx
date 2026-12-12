import { useEffect, useState, type ReactElement } from 'react'
import type { MobileAccessInfo } from '../../../../shared/protocol'

function isEnglish(): boolean {
  return document.documentElement.lang === 'en'
}

function SectionHead({ title, hint }: { title: string; hint?: string }): ReactElement {
  return (
    <div className="settings-section-head">
      <div>
        <h2>{title}</h2>
        {hint ? <p>{hint}</p> : null}
      </div>
    </div>
  )
}

export function RemoteAccessSettings(): ReactElement {
  const [info, setInfo] = useState<MobileAccessInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [port, setPort] = useState('3188')

  const applyInfo = (next: MobileAccessInfo): void => {
    setInfo(next)
    setPort(String(next.port))
  }

  useEffect(() => {
    void window.pi.getMobileAccessInfo().then(applyInfo)
  }, [])

  useEffect(() => {
    if (!info?.enabled) return
    const timer = window.setInterval(() => {
      void window.pi
        .getMobileAccessInfo()
        .then((next) => setInfo(next))
        .catch(() => undefined)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [info?.enabled])

  const configure = async (
    enabled: boolean,
    nextPort = Number(port),
    remoteEnabled = info?.remoteEnabled ?? false
  ): Promise<void> => {
    setBusy(true)
    try {
      applyInfo(await window.pi.configureMobileAccess({ enabled, port: nextPort, remoteEnabled }))
    } finally {
      setBusy(false)
    }
  }

  const pairingUrl =
    info?.running && info.code && (info.remoteUrl ?? info.urls[0])
      ? `${info.remoteUrl ?? info.urls[0]}/?code=${encodeURIComponent(info.code)}`
      : ''
  const remoteProviderLabel =
    info?.remoteProvider === 'cloudflare' ? 'Cloudflare' : '公网隧道'
  const remoteExpiresText =
    info?.remoteExpiresAt != null
      ? new Date(info.remoteExpiresAt).toLocaleTimeString(undefined, {
          hour: '2-digit',
          minute: '2-digit'
        })
      : null

  return (
    <>
      <SectionHead
        title="远程访问"
        hint="在手机浏览器中访问当前桌面会话。局域网可直接连接，外网使用 Cloudflare 临时隧道。"
      />
      <div className="settings-list">
        <div className="settings-row is-column mobile-access-row">
          <div className="mobile-access-head">
            <div className="settings-row-main">
              <div className="settings-row-title">手机访问</div>
              <div className="settings-row-sub">
                由当前电脑承载 Agent、模型配置和会话，手机浏览器只作为交互终端。
              </div>
            </div>
            <button
              className={`switch ${info?.enabled ? 'is-on' : ''}`}
              type="button"
              aria-pressed={info?.enabled === true}
              disabled={busy || !info}
              onClick={() => void configure(!info?.enabled)}
            >
              <span />
            </button>
          </div>

          <div className="mobile-access-controls">
            <label className="mobile-access-port">
              <span>端口</span>
              <input
                className="settings-input"
                type="number"
                min={1024}
                max={65535}
                value={port}
                disabled={busy}
                onChange={(event) => setPort(event.target.value)}
              />
            </label>
            <button
              className="btn-ghost"
              type="button"
              disabled={busy || !info?.running || Number(port) === info?.port}
              onClick={() => void configure(true)}
            >
              应用端口
            </button>
            <button
              className="btn-ghost"
              type="button"
              disabled={busy || !info?.running}
              onClick={async () => {
                setBusy(true)
                try {
                  applyInfo(await window.pi.rotateMobileAccessCode())
                } finally {
                  setBusy(false)
                }
              }}
            >
              更换配对码
            </button>
          </div>

          <div className="mobile-access-remote">
            <div className="settings-row-main">
              <div className="settings-row-title">公网访问</div>
              <div className="settings-row-sub">
                使用 Cloudflare Quick Tunnel 获得临时 HTTPS 地址，无需域名或路由器端口转发。
              </div>
            </div>
            <button
              className={`switch ${info?.remoteEnabled ? 'is-on' : ''}`}
              type="button"
              aria-pressed={info?.remoteEnabled === true}
              disabled={busy || !info || !info.running}
              onClick={() => void configure(true, Number(port), !info?.remoteEnabled)}
            >
              <span />
            </button>
          </div>

          {info?.remoteEnabled && !info.remoteRunning ? (
            <div className="mobile-access-recovery">
              <span>公网隧道未连接</span>
              <button
                className="btn-ghost"
                type="button"
                disabled={busy || !info.running}
                onClick={() => void configure(true, Number(port), true)}
              >
                重试公网连接
              </button>
            </div>
          ) : null}

          {info?.running ? (
            <div className="mobile-access-connection">
              {info.remoteEnabled ? (
                <label>
                  <span>{`${remoteProviderLabel}地址`}</span>
                  <input
                    className="settings-input mobile-access-url"
                    value={
                      info.remoteUrl ??
                      (isEnglish() ? 'Connecting to the public tunnel…' : '正在连接公网隧道…')
                    }
                    readOnly
                    onFocus={(event) => event.currentTarget.select()}
                  />
                </label>
              ) : null}
              <label>
                <span>手机访问地址</span>
                <input
                  className="settings-input mobile-access-url"
                  value={pairingUrl}
                  readOnly
                  onFocus={(event) => event.currentTarget.select()}
                />
              </label>
              <div className="mobile-access-code">
                <span>配对码</span>
                <strong>{info.code}</strong>
              </div>
              <div className="settings-row-sub">
                {remoteExpiresText
                  ? `当前使用 ${remoteProviderLabel}，预计 ${remoteExpiresText} 失效。`
                  : '公网地址使用加密通道，但临时地址会在隧道重启后变化。不要将地址分享给不可信的人。'}
              </div>
            </div>
          ) : null}

          {info?.error ? <div className="mobile-access-error">{info.error}</div> : null}
          {info?.remoteWarning ? (
            <div className="mobile-access-warning">{info.remoteWarning}</div>
          ) : null}
          {info?.remoteEnabled && info.remoteError ? (
            <div className="mobile-access-error">
              {info.remoteError}
              <div className="mobile-access-hint">
                可稍后重试，或安装 Tailscale 后用 <code>tailscale funnel</code> 提供稳定的 HTTPS 地址。
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </>
  )
}
