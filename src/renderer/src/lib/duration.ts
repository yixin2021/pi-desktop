/**
 * 耗时展示：
 * - 不足 1 秒：毫秒（工具调用这种短动作需要精度）
 * - 不足 1 分钟：秒
 * - 超过 1 分钟：时分秒，避免出现「69.5s」这种不直观的写法
 */
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0s'
  if (ms < 1000) return `${Math.round(ms)}ms`

  const totalSeconds = Math.floor(ms / 1000)
  if (totalSeconds < 60) {
    // 带一位小数，方便看出 1.2s 和 1.8s 的差别
    const seconds = (ms / 1000).toFixed(1)
    return `${seconds}s`
  }

  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const mmss = `${minutes}:${String(seconds).padStart(2, '0')}`
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}` : `${mmss}`
}

/**
 * 计时器文案：整分钟以上用时分秒，其余用「分:秒」，
 * 用于「等待模型响应」这类需要实时刷新的场景（不带小数，避免跳动太快）。
 */
export function formatElapsed(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00'
  const totalSeconds = Math.floor(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}
