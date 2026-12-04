import { execFile, execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { OpenerOption } from '../shared/protocol'
import { getSettings } from './settings'

const execFileAsync = promisify(execFile)

/**
 * 可选的「用其他应用打开」目标。
 * macOS 上编辑器可能装在 /Applications，也可能装在 ~/Applications
 * （JetBrains 的 Toolbox 默认就装在家目录），两处都要找。
 */
interface OpenerCandidate {
  id: string
  label: string
  /** .app 包名（不含 .app 后缀） */
  appName: string
}

const OPENER_CANDIDATES: OpenerCandidate[] = [
  { id: 'system', label: '系统默认', appName: '' },
  { id: 'vscode', label: 'Visual Studio Code', appName: 'Visual Studio Code' },
  { id: 'cursor', label: 'Cursor', appName: 'Cursor' },
  { id: 'phpstorm', label: 'PhpStorm', appName: 'PhpStorm' },
  { id: 'webstorm', label: 'WebStorm', appName: 'WebStorm' },
  { id: 'idea', label: 'IntelliJ IDEA', appName: 'IntelliJ IDEA' },
  { id: 'datagrip', label: 'DataGrip', appName: 'DataGrip' },
  { id: 'goland', label: 'GoLand', appName: 'GoLand' },
  { id: 'pycharm', label: 'PyCharm', appName: 'PyCharm' },
  { id: 'sublime', label: 'Sublime Text', appName: 'Sublime Text' },
  { id: 'zed', label: 'Zed', appName: 'Zed' },
  { id: 'textmate', label: 'TextMate', appName: 'TextMate' }
]

/** 用户的 Applications 目录：优先用 HOME（Electron 的 homedir 在某些启动方式下会取错） */
function userApplications(): string {
  const home = process.env.HOME || homedir()
  return join(home, 'Applications')
}

/** 查找 .app 的真实路径：/Applications 优先，其次 ~/Applications */
function findApp(appName: string): string | null {
  if (!appName) return null
  for (const root of ['/Applications', userApplications()]) {
    const full = join(root, `${appName}.app`)
    if (existsSync(full)) return full
  }
  return null
}

/**
 * 找 app 的图标文件。
 * 不能靠猜文件名：VS Code 的图标叫 Code.icns、JetBrains 的用产品名，
 * 统一读 Info.plist 的 CFBundleIconFile 最可靠。
 */
function findIcns(appPath: string): string | null {
  const resources = join(appPath, 'Contents', 'Resources')
  const plist = join(appPath, 'Contents', 'Info.plist')
  try {
    const out = execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleIconFile', plist], {
      encoding: 'utf8'
    }).trim()
    if (out) {
      // plist 里可能不带 .icns 后缀
      const name = out.endsWith('.icns') ? out : `${out}.icns`
      const full = join(resources, name)
      if (existsSync(full)) return full
    }
  } catch {
    // 读不到 plist 就退回候选名
  }
  const base = appPath.split('/').pop()?.replace(/\.app$/, '') ?? ''
  for (const name of ['AppIcon.icns', 'app.icns', 'electron.icns', `${base}.icns`]) {
    const full = join(resources, name)
    if (existsSync(full)) return full
  }
  return null
}

/**
 * 把 app 图标转成 PNG data URL。
 * Chromium 不认 icns，用系统自带的 sips 转一张 64px 的 PNG，
 * 结果缓存起来，避免每次打开设置都重跑一遍。
 */
const iconCache = new Map<string, string | undefined>()

function iconDataUrl(appPath: string): string | undefined {
  if (iconCache.has(appPath)) return iconCache.get(appPath)
  let result: string | undefined
  const icns = findIcns(appPath)
  if (icns) {
    const dir = mkdtempSync(join(tmpdir(), 'pi-icon-'))
    const out = join(dir, 'icon.png')
    try {
      // sips 是同步执行更简单，图标很小，耗时可忽略
      execFileSync('sips', ['-s', 'format', 'png', '-z', '64', '64', icns, '--out', out], {
        stdio: 'ignore'
      })
      if (existsSync(out)) {
        result = `data:image/png;base64,${readFileSync(out).toString('base64')}`
      }
    } catch {
      result = undefined
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  iconCache.set(appPath, result)
  return result
}

/** 本机装了哪些：只把检测到的给前端，避免选了却打不开 */
export function listAvailableOpeners(): OpenerOption[] {
  const en = getSettings().locale === 'en'
  return OPENER_CANDIDATES.filter((option) => !option.appName || findApp(option.appName) !== null).map(
    ({ id, label, appName }) => {
      const appPath = appName ? findApp(appName) : null
      const icon = appPath ? iconDataUrl(appPath) : undefined
      return { id, label: id === 'system' && en ? 'System default' : label, ...(icon ? { icon } : {}) }
    }
  )
}

/**
 * 用指定 app 打开文件。
 * 返回值区分「我处理了」和「交回系统默认」：不能用 null 表示成功，
 * 否则调用方没法判断该不该走 shell.openPath 兜底。
 */
export interface OpenResult {
  /** 是否已由指定 app 接管 */
  handled: boolean
  /** 出错时的说明；成功为 null */
  error: string | null
}

export async function openWithApp(path: string, openerId: string | undefined): Promise<OpenResult> {
  const option = OPENER_CANDIDATES.find((item) => item.id === openerId)
  // 没配置、或配置的 app 已经不在了，交给调用方退回系统默认
  if (!option || !option.appName) return { handled: false, error: null }
  const appPath = findApp(option.appName)
  if (!appPath) return { handled: false, error: null }
  try {
    // 用完整路径打开：~/Applications 下的 app 光给名字 `open -a` 不一定能找到
    await execFileAsync('open', ['-a', appPath, path])
    return { handled: true, error: null }
  } catch (error) {
    return {
      handled: true,
      error:
        getSettings().locale === 'en'
          ? `Failed to open with ${option.label}: ${String(error)}`
          : `用 ${option.label} 打开失败：${String(error)}`
    }
  }
}
