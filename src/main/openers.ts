import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { promisify } from 'node:util'
import type { OpenerOption } from '../shared/protocol'

const execFileAsync = promisify(execFile)

/**
 * 可选的「用其他应用打开」目标。
 * macOS 上这些 app 都装在 /Applications，用 `open -a` 拉起最省事，
 * 不需要为每个编辑器单独接 CLI。
 */
interface OpenerCandidate extends OpenerOption {
  /** 传给 `open -a` 的应用名；空表示交给系统默认程序 */
  appName: string
}

const OPENER_CANDIDATES: OpenerCandidate[] = [
  { id: 'system', label: '系统默认', appName: '' },
  { id: 'vscode', label: 'Visual Studio Code', appName: 'Visual Studio Code' },
  { id: 'cursor', label: 'Cursor', appName: 'Cursor' },
  { id: 'phpstorm', label: 'PhpStorm', appName: 'PhpStorm' },
  { id: 'webstorm', label: 'WebStorm', appName: 'WebStorm' },
  { id: 'idea', label: 'IntelliJ IDEA', appName: 'IntelliJ IDEA' },
  { id: 'sublime', label: 'Sublime Text', appName: 'Sublime Text' },
  { id: 'zed', label: 'Zed', appName: 'Zed' }
]

/** 本机装了哪些：只把检测到的给前端，避免选了却打不开 */
export function listAvailableOpeners(): OpenerOption[] {
  return OPENER_CANDIDATES.filter((option) => {
    if (!option.appName) return true
    return existsSync(`/Applications/${option.appName}.app`)
  }).map(({ id, label }) => ({ id, label }))
}

/** 用指定 app 打开文件；返回错误信息，成功时返回 null */
export async function openWithApp(path: string, openerId: string | undefined): Promise<string | null> {
  const option = OPENER_CANDIDATES.find((item) => item.id === openerId)
  // 没配置、或配置的 app 已经不在了，都退回系统默认程序
  if (!option || !option.appName) return null
  if (!existsSync(`/Applications/${option.appName}.app`)) return null
  try {
    await execFileAsync('open', ['-a', option.appName, path])
    return null
  } catch (error) {
    return `用 ${option.label} 打开失败：${String(error)}`
  }
}
