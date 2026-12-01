import { useEffect, useRef, useState, type ReactElement } from 'react'
import type { UpdateState } from '../../../shared/protocol'
import { Icon } from './Icon'

/**
 * 启动后自动检查更新的左下角提醒。
 *
 * 只在有结论时出现：发现新版本 / 下载中 / 下载完成 / 已经是最新；
 * 检查中和出错都不打扰，避免每次启动弹一次失败提示。
 */
export function UpdateNotice(): ReactElement | null {
  const [state, setState] = useState<UpdateState | null>(null)
  const [hidden, setHidden] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const lastStatus = useRef<string | null>(null)

  useEffect(() => {
    let alive = true
    void window.pi.getUpdateState().then((next) => {
      if (alive) setState(next)
    })
    const off = window.pi.onUpdateState((next) => {
      // 只有状态变化时重新出现，下载进度不会把用户关掉的提醒再弹回来
      if (next.status !== lastStatus.current) setHidden(null)
      lastStatus.current = next.status
      setState(next)
    })
    return () => {
      alive = false
      off()
    }
  }, [])

  // 「已经是最新版本」只停留几秒，不长期占位
  useEffect(() => {
    if (state?.status !== 'latest') return
    const timer = window.setTimeout(() => setHidden('latest'), 6000)
    return () => window.clearTimeout(timer)
  }, [state?.status, state?.version])

  const status = state?.status
  if (!state || !status) return null
  if (status === 'idle' || status === 'checking' || status === 'error') return null
  if (hidden === status) return null

  const percent = state.percent ?? 0

  const download = async (): Promise<void> => {
    setBusy(true)
    try {
      await window.pi.downloadUpdate()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="update-notice" role="status">
      <div className="update-notice-head">
        <span className="update-notice-title">
          {status === 'available'
            ? '发现新版本'
            : status === 'downloading'
              ? '正在下载更新'
              : status === 'downloaded'
                ? '更新已就绪'
                : '已经是最新版本'}
        </span>
        {status === 'available' && state.version ? (
          <span className="update-notice-badge">v{state.version}</span>
        ) : null}
        <button
          className="update-notice-close"
          type="button"
          title="关闭"
          onClick={() => setHidden(status)}
        >
          <Icon name="x" size={12} />
        </button>
      </div>

      {status === 'available' ? (
        <div className="update-notice-body">
          <span>当前版本</span>
          <span className="mono"> v{state.currentVersion}</span>
        </div>
      ) : null}
      {status === 'downloading' ? (
        <>
          <div className="update-notice-body">{percent}%</div>
          <div className="update-notice-bar">
            <div className="update-notice-bar-fill" style={{ width: `${Math.max(2, percent)}%` }} />
          </div>
        </>
      ) : null}
      {status === 'downloaded' ? (
        <div className="update-notice-body">
          {state.manual ? '安装包已打开，拖到「应用程序」完成更新' : '重启应用后安装'}
        </div>
      ) : null}
      {status === 'latest' ? (
        <div className="update-notice-body">
          <span>当前版本</span>
          <span className="mono"> v{state.currentVersion}</span>
        </div>
      ) : null}

      {status === 'available' || status === 'downloaded' ? (
        <div className="update-notice-actions">
          <button
            className="btn btn-primary"
            type="button"
            disabled={busy}
            onClick={() => {
              if (status === 'available') void download()
              else window.pi.installUpdate()
            }}
          >
            {status === 'available'
              ? state.manual
                ? '下载安装包'
                : '下载更新'
              : state.manual
                ? '打开安装包'
                : '重启并安装'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
