import { useEffect, useRef, useState, type ReactElement } from 'react'
import { isMobileWeb, useAppStore, useWorkspace } from '../store/app-store'
import { Icon } from './Icon'
import { formatTokens } from '../lib/format'

/** 大窗口下几 k 的用量取整后就是 0%，看着像没生效，小于 1% 时给一位小数 */
function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (value < 1) return value.toFixed(1)
  return String(Math.round(value))
}

/**
 * Token 与上下文用量。
 *
 * 这两项是「需要时才看」的信息，常驻一整行会一直占着输入框下方。
 * 现在收成模型左侧的一个环形图标：环本身就表示上下文占用，
 * 悬停/聚焦/点击时再展开明细。
 */
export function UsageRing(): ReactElement {
  const { context, contextDetails, sessionTokens, cacheReadTokens, inputTokens, outputTokens, streaming } =
    useWorkspace()
  const fetchContextDetails = useAppStore((state) => state.fetchContextDetails)
  const compactSession = useAppStore((state) => state.compactSession)
  const openSettings = useAppStore((state) => state.openSettings)
  const pinnedCount = useAppStore((state) => state.settings?.pinnedContext?.length ?? 0)
  const [open, setOpen] = useState(false)
  /** 键盘聚焦时也展开：只用键盘的人不该够不到这份信息 */
  const [focused, setFocused] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const hideTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => () => window.clearTimeout(hideTimer.current), [])

  const percent = Math.max(0, Math.min(100, contextDetails?.percent ?? context?.percent ?? 0))
  const cacheTotal = inputTokens + cacheReadTokens
  const cacheHit = cacheTotal > 0 ? Math.round((cacheReadTokens / cacheTotal) * 100) : 0
  const details = contextDetails
  const windowSize = details?.contextWindow ?? context?.contextWindow ?? 0
  const usedTokens = details?.tokens ?? context?.tokens ?? 0
  const hasUsage = sessionTokens > 0 || usedTokens > 0

  const show = (): void => {
    window.clearTimeout(hideTimer.current)
    if (!open) fetchContextDetails()
    setOpen(true)
  }
  /** 鼠标移开时留一点缓冲，避免在图标与面板之间移动时闪断 */
  const scheduleHide = (): void => {
    if (focused) return
    window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setOpen(false), 160)
  }

  const compact = (): void => {
    setOpen(false)
    compactSession()
  }

  // 新会话用量全为 0，图标只会制造噪音
  if (!hasUsage) return <></>

  const expanded = open || focused
  // 占用越高环越醒目：接近上限时改用警示色
  const ringColor = percent >= 95 ? 'var(--danger)' : percent >= 80 ? 'var(--warn-text)' : 'var(--accent)'

  return (
    <div
      className="usage-ring-wrap"
      ref={wrapRef}
      onMouseEnter={show}
      onMouseLeave={scheduleHide}
    >
      {expanded ? (
        <div className="status-panel usage-panel">
          <div className="status-panel-head">
            <span className="status-panel-title">
              <Icon name="database" size={14} />
              Token 用量
            </span>
            <strong>{formatTokens(sessionTokens)} tok</strong>
          </div>
          <div className="status-panel-rows">
            <span>缓存命中</span>
            <span>{cacheHit}%</span>
            <span>未缓存输入</span>
            <span>{formatTokens(inputTokens)} tok</span>
            <span>缓存读取</span>
            <span>{formatTokens(cacheReadTokens)} tok</span>
            <span>输出</span>
            <span>{formatTokens(outputTokens)} tok</span>
          </div>
          <div className="status-panel-head is-sub">
            <span className="status-panel-title">上下文已用 {formatPercent(percent)}%</span>
            <strong>
              ~{formatTokens(usedTokens)} / {formatTokens(windowSize)}
            </strong>
          </div>
          <div className="context-bar">
            <div className="context-bar-fill" style={{ width: `${Math.max(1, percent)}%` }} />
          </div>
          {percent >= 80 ? (
            <div className={`context-warning ${percent >= 95 ? 'is-critical' : ''}`}>
              <span>{percent >= 95 ? '上下文即将用尽' : '上下文占用较高'}</span>
              <button type="button" onClick={compact}>
                压缩会话
              </button>
            </div>
          ) : null}
          <div className="status-panel-rows">
            <span>
              <i className="context-dot is-system" />
              系统提示词
            </span>
            <span>~{formatTokens(details?.systemTokens ?? 0)}</span>
            <span>
              <i className="context-dot is-tools" />
              工具定义
            </span>
            <span>~{formatTokens(details?.toolTokens ?? 0)}</span>
            <span>
              <i className="context-dot is-messages" />
              对话消息
            </span>
            <span>~{formatTokens(details?.messageTokens ?? 0)}</span>
          </div>
          <div className="status-panel-foot">
            <button
              className="status-panel-compact"
              type="button"
              disabled={streaming}
              title={streaming ? '当前回合结束后可压缩' : '压缩当前会话上下文'}
              onClick={compact}
            >
              <Icon name="archive" size={12} />
              压缩
            </button>
            {!isMobileWeb() ? (
              <button
                className="status-panel-settings"
                type="button"
                title={pinnedCount > 0 ? `已固定 ${pinnedCount} 条上下文` : '压缩策略与固定上下文'}
                onClick={() => {
                  setOpen(false)
                  openSettings('context')
                }}
              >
                <Icon name="settings" size={12} />
                上下文管理
                {pinnedCount > 0 ? <span className="status-panel-badge">{pinnedCount}</span> : null}
                <Icon name="chevron-right" size={11} />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <button
        className={`usage-ring ${expanded ? 'is-open' : ''} ${streaming ? 'is-running' : ''}`}
        type="button"
        title={`Token ${formatTokens(sessionTokens)} · 上下文 ${formatPercent(percent)}%`}
        aria-label={`Token ${formatTokens(sessionTokens)}，上下文已用 ${formatPercent(percent)}%`}
        aria-expanded={expanded}
        onClick={() => setOpen(!open)}
        onFocus={() => {
          setFocused(true)
          fetchContextDetails()
        }}
        onBlur={() => {
          setFocused(false)
          setOpen(false)
        }}
      >
        <span
          className="usage-ring-dial"
          style={{ background: `conic-gradient(${ringColor} ${percent}%, var(--border-3) 0)` }}
        />
      </button>
    </div>
  )
}
