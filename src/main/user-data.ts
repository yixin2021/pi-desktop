import { cpSync, existsSync } from 'node:fs'
import { join } from 'node:path'

/** 旧版本用过的 userData 目录名，按新到旧排列；迁移时逐个合并。 */
export const LEGACY_USER_DATA_NAMES = ['pi-harness', 'Pi Harness', 'pi-desktop', 'Pi Desktop']

/** Chromium 的单实例锁和调试端口文件不能跨进程复制，否则新实例会连到旧进程。 */
const SKIP_PATTERN = /[\\/](SingletonLock|SingletonSocket|SingletonCookie|DevToolsActivePort)$/

/**
 * 把旧目录合并进当前目录。已存在的文件不覆盖，旧目录保留以便回退旧版本。
 * 返回实际合并的旧目录，便于调用方记录或测试。
 */
export function mergeLegacyUserData(current: string, legacyNames = LEGACY_USER_DATA_NAMES): string[] {
  if (existsSync(current)) return []
  const parent = join(current, '..')
  const merged: string[] = []
  for (const name of legacyNames) {
    const legacy = join(parent, name)
    if (legacy === current || !existsSync(legacy)) continue
    try {
      cpSync(legacy, current, {
        recursive: true,
        force: false,
        errorOnExist: false,
        filter: (source) => !SKIP_PATTERN.test(source)
      })
      merged.push(legacy)
    } catch (error) {
      console.error(`[userData] legacy migration failed: ${String(error)}`)
    }
  }
  return merged
}
