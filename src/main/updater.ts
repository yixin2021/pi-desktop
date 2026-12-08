import { app, dialog, net, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import { spawnSync } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import type { UpdateState } from '../shared/protocol'
import { getSettings } from './settings'

/**
 * 自动更新。
 *
 * 只在打包后的应用里生效：开发模式下没有 app-update.yml，检查会直接失败，
 * 所以这里显式跳过，避免开发者每次启动都看到一个错误。
 *
 * 更新源是 GitHub Releases（见 package.json 的 build.publish）。
 * macOS 的 Squirrel 只接受签名一致的安装包，未签名构建会直接报
 * 「应用未签名，系统拒绝安装这次更新」，所以这里按签名情况分两条路：
 * 已签名走 electron-updater 自动安装，未签名下载 dmg 打开让用户手动覆盖。
 */

type Emit = (state: UpdateState) => void

let emit: Emit | null = null
let wired = false

const en = (): boolean => getSettings().locale === 'en'

function text(zh: string, english: string): string {
  return en() ? english : zh
}

/** 当前状态缓存，渲染进程晚挂载时能立刻拿到 */
let current: UpdateState = { status: 'idle', currentVersion: app.getVersion() }

/** 未签名构建：改为下载 dmg 手动安装 */
let manualMode = false
/** 已下载好的安装包路径（manualMode 时有效） */
let installerPath: string | null = null
/** update-available 里拿到的版本与文件清单 */
let pendingVersion: string | null = null
let pendingFiles: Array<{ url: string; size?: number }> = []

/** 正在运行的对话数量由主进程根据 agent 事件维护 */
let runningConversations: () => number = () => 0

export function setRunningConversationsProvider(provider: () => number): void {
  runningConversations = provider
}

function publish(next: UpdateState): void {
  current = next
  emit?.(next)
}

export function getUpdateState(): UpdateState {
  return current
}

/** 判断当前 .app 是否带 Developer ID / Apple Development 签名 */
function macAppSigned(): boolean {
  if (process.platform !== 'darwin') return true
  try {
    const bundle = app.getPath('exe').replace(/\/Contents\/MacOS\/[^/]+$/, '')
    const result = spawnSync('codesign', ['-dv', '--verbose=2', bundle], { encoding: 'utf8' })
    const text = `${result.stdout ?? ''}${result.stderr ?? ''}`
    return /Authority=(Developer ID Application|Apple Development|Mac Developer)/.test(text)
  } catch {
    return false
  }
}

/** 从 app-update.yml 读仓库，用来拼 GitHub 的 latest 下载地址 */
function updateRepo(): { owner: string; repo: string } | null {
  try {
    const yml = readFileSync(join(process.resourcesPath, 'app-update.yml'), 'utf8')
    const owner = /^owner:\s*(.+)$/m.exec(yml)?.[1]?.trim()
    const repo = /^repo:\s*(.+)$/m.exec(yml)?.[1]?.trim()
    return owner && repo ? { owner, repo } : null
  } catch {
    return null
  }
}

/**
 * 未签名构建的下载：直接取 GitHub Release 里的 dmg，
 * 走到「下载」目录后用系统默认方式打开，由用户拖进「应用程序」覆盖安装。
 */
async function downloadInstaller(): Promise<void> {
  const repo = updateRepo()
  if (!repo) throw new Error(text('缺少更新源配置（app-update.yml）', 'Missing update source configuration (app-update.yml)'))
  const name = pendingFiles.find((file) => file.url.endsWith('.dmg'))?.url
  if (!name) throw new Error(text('这个版本没有提供 dmg 安装包', 'This release has no DMG installer'))
  const url = `https://github.com/${repo.owner}/${repo.repo}/releases/latest/download/${encodeURIComponent(name)}`
  const dir = app.getPath('downloads')
  mkdirSync(dir, { recursive: true })
  const target = join(dir, name)
  const part = `${target}.download`
  rmSync(part, { force: true })

  const response = await net.fetch(url)
  if (!response.ok || !response.body) {
    throw new Error(text(`下载安装包失败：HTTP ${response.status}`, `Download failed: HTTP ${response.status}`))
  }
  const total = Number(response.headers.get('content-length')) || pendingFiles.find((f) => f.url === name)?.size || 0
  const version = pendingVersion ?? undefined
  const stream = createWriteStream(part)
  let transferred = 0
  const reader = response.body.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      transferred += value.byteLength
      stream.write(Buffer.from(value))
      if (total > 0) {
        publish({
          status: 'downloading',
          currentVersion: app.getVersion(),
          version,
          manual: true,
          percent: Math.min(99, Math.round((transferred / total) * 100)),
          transferred,
          total
        })
      }
    }
  } finally {
    await new Promise<void>((resolve, reject) => {
      stream.end(() => resolve())
      stream.on('error', reject)
    })
  }

  if (existsSync(target)) rmSync(target, { force: true })
  renameSync(part, target)
  installerPath = target
  publish({
    status: 'downloaded',
    currentVersion: app.getVersion(),
    version,
    manual: true,
    percent: 100
  })
  await openInstallerAndQuit()
}

/**
 * 未签名构建没有 Squirrel 安装器，只能打开 dmg 让用户覆盖安装。
 * dmg 自身无法在挂载时执行脚本，所以由应用在打开安装包后主动退出，
 * 避免用户还要手动 Cmd+Q 才能替换旧版本。
 */
async function openInstallerAndQuit(): Promise<void> {
  if (!installerPath || !existsSync(installerPath)) {
    publish({
      status: 'error',
      currentVersion: app.getVersion(),
      error: text('安装包不存在，请重新下载', 'Installer missing, please download again'),
    })
    return
  }
  const running = runningConversations()
  if (running > 0 && !confirmQuitWithRunningChats(running)) return
  const error = await shell.openPath(installerPath)
  if (error) {
    publish({ status: 'error', currentVersion: app.getVersion(), error })
    return
  }
  // 留一点时间让 Finder 完成 dmg 挂载，再退出并释放旧版本
  setTimeout(() => app.quit(), 800)
}

/** 退出会中断正在跑的对话，先让用户确认 */
function confirmQuitWithRunningChats(count: number): boolean {
  const en = getSettings().locale === 'en'
  const choice = dialog.showMessageBoxSync({
    type: 'warning',
    title: en ? 'Conversation in progress' : '有对话正在运行',
    message: en
      ? `${count} conversation${count > 1 ? 's' : ''} still running`
      : `${count} 个对话正在运行`,
    detail: en
      ? 'Opening the installer quits Pi Harness and interrupts running conversations. Continue?'
      : '打开安装包会退出 Pi Harness，正在运行的对话会被中断。是否继续？',
    buttons: en ? ['Quit and open installer', 'Cancel'] : ['退出并打开安装包', '取消'],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  })
  return choice === 0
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
  autoUpdater.forceDevUpdateConfig = false
  manualMode = !macAppSigned()

  autoUpdater.on('checking-for-update', () => {
    publish({ status: 'checking', currentVersion: app.getVersion() })
  })

  autoUpdater.on('update-available', (info) => {
    pendingVersion = info.version
    pendingFiles = (info.files ?? []).map((file) => ({ url: file.url, size: file.size }))
    installerPath = null
    publish({
      status: 'available',
      currentVersion: app.getVersion(),
      version: info.version,
      notes: typeof info.releaseNotes === 'string' ? info.releaseNotes : undefined,
      manual: manualMode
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
  const localized = (zh: string, english: string): string => (en() ? english : zh)
  if (/net::|ENOTFOUND|ETIMEDOUT|ECONNREFUSED/i.test(text)) {
    return localized('网络不可用，检查更新失败', 'Network unavailable; update check failed')
  }
  if (/404|latest-mac\.yml/i.test(text)) {
    return localized('还没有发布版本，或发布信息不完整', 'No published release or incomplete release metadata')
  }
  if (/code signature|not signed/i.test(text)) {
    return localized('应用未签名，系统拒绝安装这次更新', 'App is unsigned; macOS rejected this update')
  }
  return text
}

/** 检查更新；开发模式下直接返回不可用 */
export async function checkForUpdates(): Promise<UpdateState> {
  if (!app.isPackaged) {
    const state: UpdateState = {
      status: 'error',
      currentVersion: app.getVersion(),
      error: text('开发模式下不检查更新', 'Update checks are disabled in development'),
    }
    publish(state)
    return state
  }
  if (!updateRepo()) {
    const state: UpdateState = {
      status: 'error',
      currentVersion: app.getVersion(),
      error: text('缺少更新源配置，无法检查更新', 'Missing update source configuration')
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
    if (manualMode) await downloadInstaller()
    else await autoUpdater.downloadUpdate()
  } catch (error) {
    publish({ status: 'error', currentVersion: app.getVersion(), error: humanizeError(error) })
  }
}

/** 签名构建：退出并安装；未签名构建：打开 dmg 后退出，方便直接覆盖安装 */
export function quitAndInstall(): void {
  if (manualMode) {
    void openInstallerAndQuit()
    return
  }
  // isSilent=false 会走正常的安装界面，isForceRunAfter=true 装完自动拉起
  setImmediate(() => autoUpdater.quitAndInstall(false, true))
}
