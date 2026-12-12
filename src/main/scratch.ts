import { homedir } from 'node:os'
import { join } from 'node:path'

/**
 * 内置「默认工作区」：不属于任何项目的草稿目录，放在 ~/.pi 下与 pi 自己的配置同级。
 *
 * 这里只算路径，不建目录：取路径、判断归属这类操作非常频繁，一旦带上建目录的
 * 副作用，用户删掉草稿目录后就会在下次访问时被悄悄复活。目录只在真正要在其中
 * 开一次会话时由 agent host 创建。
 */
export function scratchWorkspacePath(): string {
  return join(homedir(), '.pi', 'desktop-workspace')
}
