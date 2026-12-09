import type { Locale } from './i18n'
import type { SubagentRun } from '../../../shared/protocol'

/** 日期时间格式化使用的区域设置，跟随界面语言 */
export function dateLocale(locale: Locale): string {
  return locale === 'en' ? 'en-US' : 'zh-CN'
}

/**
 * token 数量的统一显示规则：万级用 k，百万级用 M。
 * 之前三处各写一份，百万以上有的显示 1200000、有的显示 1200.0k，
 * 统一到这里，避免同一份数字在对话、轨迹、状态栏长得不一样。
 */
export function formatTokens(value: number): string {
  const n = Number.isFinite(value) && value > 0 ? value : 0
  // 阈值按「四舍五入后会不会进位」取：999,949 按 k 会显示成 1000k，直接升到 M
  if (n >= 999_500) {
    const m = n / 1_000_000
    return `${m >= 9.95 ? Math.round(m) : m.toFixed(1)}M`
  }
  if (n >= 1_000) {
    const k = n / 1_000
    // 99,999 按一位小数会变成 100.0k，这里直接取整
    return `${k >= 99.95 ? Math.round(k) : k.toFixed(1)}k`
  }
  return String(Math.round(n))
}

/** 运行中的子代理只有 totalTokens；终态产物才有 usage 明细 */
export function subagentTokenCount(run: SubagentRun): number | null {
  if (typeof run.totalTokens === 'number' && run.totalTokens > 0) return run.totalTokens
  if (run.usage) return run.usage.input + run.usage.output
  return null
}
