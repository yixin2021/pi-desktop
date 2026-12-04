import { useEffect, useRef, useState, type ReactElement } from 'react'
import type { UpdateState } from '../../../shared/protocol'
import { useAppStore } from '../store/app-store'
import { Icon } from './Icon'
import { UpdateNotesDialog } from './UpdateNotesDialog'

/** 本次运行里已经提醒过的版本：组件重新挂载时不再重复弹窗 */
const announcedVersions = new Set<string>()

/**
 * 启动后自动检查更新的左下角提醒。
 *
 * 只在新版本相关时出现：发现新版本 / 下载中 / 下载完成；
 * 已经是最新、检查中和出错都不打扰，避免每次启动都弹一次。
 */
export function UpdateNotice(): ReactElement | null {
  const settingsOpen = useAppStore((state) => state.settingsOpen)
  const [state, setState] = useState<UpdateState | null>(null)
  const [hidden, setHidden] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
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

  // 发现新版本时自动弹一次更新说明，同一个版本只提醒一次
  useEffect(() => {
    if (!state) return
    if (state.status !== 'available' || !state.version) return
    if (announcedVersions.has(state.version)) return
    announcedVersions.add(state.version)
    setDialogOpen(true)
  }, [state])

  const status = state?.status
  const showCard =
    !!state &&
    !!status &&
    !settingsOpen &&
    status !== 'idle' &&
    status !== 'checking' &&
    status !== 'error' &&
    status !== 'latest' &&
    hidden !== status

  if (!state || !status) return null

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
    <>
      {showCard ? (
        <div className="update-notice" role="status">
          <div className="update-notice-head">
            <span className="update-notice-title">
              {status === 'available'
                ? '发现新版本'
                : status === 'downloading'
                  ? '正在下载更新'
                  : '更新已就绪'}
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
          {status === 'available' || status === 'downloaded' ? (
            <button className="update-notice-link" type="button" onClick={() => setDialogOpen(true)}>
              <Icon name="file" size={12} />
              查看更新内容
            </button>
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
      ) : null}
      {dialogOpen ? (
        <UpdateNotesDialog
          update={state}
          busy={busy}
          onClose={() => setDialogOpen(false)}
          onPrimary={() => {
            if (state.status === 'available') void download()
            else if (state.status === 'downloaded') window.pi.installUpdate()
          }}
        />
      ) : null}
    </>
  )
}
