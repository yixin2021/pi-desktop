import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '../shared/protocol'

/**
 * 自动更新。
 *
 * 只在打包后的应用里生效：开发模式下没有 app-update.yml，检查会直接失败，
 * 所以这里显式跳过，避免开发者每次启动都看到一个错误。
 *
 * 更新源是 GitHub Releases（见 package.json 的 build.publish），
 * 应用未签名时 macOS 仍会下载并安装，但系统可能提示「无法验证开发者」。
 */

type Emit = (state: UpdateState) => void

let emit: Emit | null = null
let wired = false

/** 当前状态缓存，渲染进程晚挂载时能立刻拿到 */
let current: UpdateState = { status: 'idle', currentVersion: app.getVersion() }

function publish(next: UpdateState): void {
  current = next
  emit?.(next)
}

export function getUpdateState(): UpdateState {
  return current
}

export function initUpdater(onChange: Emit): void {
  emit = onChange
  if (wired) {
    // 重复绑定只更新回调，事件监听不重复注册
    emit(current)
    return
  }
  wired = true

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  // 未签名构建也允许更新，否则 macOS 上会直接报错
  autoUpdater.forceDevUpdateConfig = false

  autoUpdater.on('checking-for-update', () => {
    publish({ status: 'checking', currentVersion: app.getVersion() })
  })

  autoUpdater.on('update-available', (info) => {
    publish({
      status: 'available',
      currentVersion: app.getVersion(),
      version: info.version,
      notes: typeof info.releaseNotes === 'string' ? info.releaseNotes : undefined
    })
  })

  autoUpdater.on('update-not-available', () => {
    publish({ status: 'latest', currentVersion: app.getVersion() })
  })

  autoUpdater.on('download-progress', (progress) => {
    publish({
      status: 'downloading',
      currentVersion: app.getVersion(),
      version: current.version,
      percent: Math.round(progress.percent),
      transferred: progress.transferred,
      total: progress.total
    })
  })

  autoUpdater.on('update-downloaded', (info) => {
    publish({
      status: 'downloaded',
      currentVersion: app.getVersion(),
      version: info.version
    })
  })

  autoUpdater.on('error', (error) => {
    publish({
      status: 'error',
      currentVersion: app.getVersion(),
      error: humanizeError(error)
    })
  })
}

/** electron-updater 的报错偏技术化，转成能看懂的一句话 */
function humanizeError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  if (/net::|ENOTFOUND|ETIMEDOUT|ECONNREFUSED/i.test(text)) {
    return '网络不可用，检查更新失败'
  }
  if (/404|latest-mac\.yml/i.test(text)) {
    return '还没有发布版本，或发布信息不完整'
  }
  if (/code signature|not signed/i.test(text)) {
    return '应用未签名，系统拒绝安装这次更新'
  }
  return text
}

/** 检查更新；开发模式下直接返回不可用 */
export async function checkForUpdates(): Promise<UpdateState> {
  if (!app.isPackaged) {
    const state: UpdateState = {
      status: 'error',
      currentVersion: app.getVersion(),
      error: '开发模式下不检查更新'
    }
    publish(state)
    return state
  }
  try {
    await autoUpdater.checkForUpdates()
  } catch (error) {
    publish({ status: 'error', currentVersion: app.getVersion(), error: humanizeError(error) })
  }
  return current
}

export async function downloadUpdate(): Promise<void> {
  try {
    await autoUpdater.downloadUpdate()
  } catch (error) {
    publish({ status: 'error', currentVersion: app.getVersion(), error: humanizeError(error) })
  }
}

/** 退出并安装；调用后进程会重启 */
export function quitAndInstall(): void {
  // isSilent=false 会走正常的安装界面，isForceRunAfter=true 装完自动拉起
  setImmediate(() => autoUpdater.quitAndInstall(false, true))
}
