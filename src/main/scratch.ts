import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/**
 * 内置「默认工作区」：不属于任何项目的草稿目录。
 * 放在 ~/.pi 下与 pi 自己的配置同级，方便用户直接找到 agent 写出来的文件。
 */
export function scratchWorkspace(): string {
  return join(homedir(), '.pi', 'desktop-workspace')
}

/** 启动时确保目录存在：会话 cwd 必须指向真实目录 */
export function ensureScratchWorkspace(): string {
  const dir = scratchWorkspace()
  try {
    mkdirSync(dir, { recursive: true })
  } catch {
    // 建不出来就让后续流程按「工作区不存在」报错，不阻塞启动
  }
  return dir
}
