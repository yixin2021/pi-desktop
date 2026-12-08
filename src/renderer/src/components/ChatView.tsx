import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { UiItem } from '../../../shared/protocol'
import { isMobileWeb, sessionKey, useAppStore, useWorkspace } from '../store/app-store'
import { ApprovalCard } from './ApprovalCard'
import { Composer } from './Composer'
import { Icon } from './Icon'
import { MessageView, ProcessGroup } from './MessageView'
import { MessageRail } from './MessageRail'
import { MessageSearch } from './MessageSearch'
import { SubagentStrip } from './SubagentStrip'
import { PiLogo } from './PiLogo'
import { formatElapsed } from '../lib/duration'
import { formatTokens } from '../lib/format'

function EmptyState(): ReactElement {
  const sendPrompt = useAppStore((state) => state.sendPrompt)
  const prompts = [
    { icon: 'search', title: '摸清这个仓库', text: '先通读这个仓库，说明它做什么、入口在哪里、有哪些模块' },
    { icon: 'terminal', title: '跑一遍测试', text: '找出这个项目的测试命令，运行一遍并总结失败原因' },
    { icon: 'file', title: '看看最近的改动', text: '总结最近几次提交改了什么，有没有潜在风险' }
  ]
  return (
    <div className="empty-state">
      <div className="empty-mark">
        <PiLogo size={22} />
      </div>
      <h1>今天要写点什么？</h1>
      <p className="empty-sub">pi 会直接读写当前工作区，执行命令前会先征求你的同意。</p>
      <div className="empty-cards">
        {prompts.map((prompt) => (
          <button key={prompt.title} className="empty-card" type="button" onClick={() => sendPrompt(prompt.text)}>
            <Icon name={prompt.icon} size={16} />
            <div>
              <div className="empty-card-title">{prompt.title}</div>
              <div className="empty-card-text">{prompt.text}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

function SessionLoading(): ReactElement {
  return (
    <div className="chat-loading" aria-busy="true">
      <span className="spinner" />
      <span>加载会话…</span>
    </div>
  )
}

function LiveMessage(): ReactElement {
  const { liveText, liveThinking, approvals, runStartedAt } = useWorkspace()
  const liveThinkingRef = useRef<HTMLDivElement | null>(null)
  const waitingApproval = approvals.length > 0
  // 本轮实时耗时：每 500ms 刷新，等待模型响应时也能看到时间在走
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  const elapsed = runStartedAt ? formatElapsed(now - runStartedAt) : null
  useEffect(() => {
    const el = liveThinkingRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [liveThinking])
  // 仅当既没有文本也没有思考、且在等审批时，才让审批卡片完全接管
  if (!liveText.trim() && !liveThinking.trim() && waitingApproval) return <></>
  return (
    <div className="msg assistant">
      <div className="assistant-body">
        {liveThinking.trim() ? (
          <div className="thinking is-open">
            <div className="thinking-row static">
              <Icon name="thought" size={14} />
              <span>正在思考</span>
              <span className="thinking-dot" />
              <span className="shimmer-text">推理中</span>
              {elapsed ? <span className="live-elapsed">{elapsed}</span> : null}
            </div>
            <div className="thinking-body is-live" ref={liveThinkingRef}>
              {liveThinking}
            </div>
          </div>
        ) : null}
        {liveText.trim() ? (
          <div className="live-text">
            {liveText}
            <span className="caret" />
            {elapsed ? <span className="live-elapsed">{elapsed}</span> : null}
          </div>
        ) : waitingApproval ? null : (
          <div className="typing-row">
            <span className="spinner" />
            <span className="shimmer-text">{liveThinking.trim() ? '整理回答中' : '等待模型响应'}</span>
            {elapsed ? <span className="live-elapsed">{elapsed}</span> : null}
          </div>
        )}
      </div>
    </div>
  )
}

/** 大窗口下几 k 的用量取整后就是 0%，看着像没生效，小于 1% 时给一位小数 */
function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (value < 1) return value.toFixed(1)
  return String(Math.round(value))
}

function StatusBar(): ReactElement {
  const {
    context,
    contextDetails,
    sessionTokens,
    cacheReadTokens,
    inputTokens,
    outputTokens,
    streaming
  } = useWorkspace()
  const fetchContextDetails = useAppStore((state) => state.fetchContextDetails)
  const compactSession = useAppStore((state) => state.compactSession)
  const openSettings = useAppStore((state) => state.openSettings)
  const pinnedCount = useAppStore((state) => state.settings?.pinnedContext?.length ?? 0)
  const [panel, setPanel] = useState<'usage' | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!panel) return
    const onDown = (event: MouseEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setPanel(null)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [panel])

  const percent = Math.max(0, Math.min(100, contextDetails?.percent ?? context?.percent ?? 0))
  const cacheTotal = inputTokens + cacheReadTokens
  const cacheHit = cacheTotal > 0 ? Math.round((cacheReadTokens / cacheTotal) * 100) : 0
  const details = contextDetails
  const windowSize = details?.contextWindow ?? context?.contextWindow ?? 0
  const usedTokens = details?.tokens ?? context?.tokens ?? 0
  const hasUsage = sessionTokens > 0 || usedTokens > 0

  const toggleUsage = (): void => {
    if (panel !== 'usage') fetchContextDetails()
    setPanel(panel === 'usage' ? null : 'usage')
  }

  const compact = (): void => {
    setPanel(null)
    compactSession()
  }

  // 新会话用量全为 0，状态栏只会制造噪音
  if (!hasUsage) return <></>

  return (
    <div className="status-wrap" ref={wrapRef}>
      {panel === 'usage' ? (
        <div className="status-panel">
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
                  setPanel(null)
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

      <div className="status-bar">
        <button className={`status-group ${panel === 'usage' ? 'is-open' : ''}`} type="button" onClick={toggleUsage}>
          <Icon name="database" size={12} />
          {formatTokens(sessionTokens)} tok
          <span className="status-sep">·</span>
          <span
            className="context-ring"
            style={{ background: `conic-gradient(var(--accent) ${percent}%, var(--border-2) 0)` }}
          />
          上下文 {formatPercent(percent)}%
        </button>
      </div>
    </div>
  )
}

export function ChatView(): ReactElement {
  const { messages, streaming, approvals, liveText, liveThinking, sessionLoading, sessionsLoading, booted } =
    useWorkspace()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const stickToBottom = useRef(true)
  /** 往上翻历史、离开底部时浮出「跳到最新」 */
  const [showJump, setShowJump] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  /**
   * 正在看的这个会话：滑一下或点一下就算读过了。
   * 侧栏的未读点只在「跑完那会儿没在看」时点亮，所以这里补一次清除，
   * 不用等用户重新打开会话。
   */
  const markSessionRead = useCallback((): void => {
    const state = useAppStore.getState()
    const workspace = state.active
    const file = workspace ? state.slices[workspace]?.session?.file ?? null : null
    if (!workspace || !file) return
    if (!state.unreadSessions[sessionKey(workspace, file)]) return
    state.clearSessionUnread(workspace, file)
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onScroll = (): void => {
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 140
      stickToBottom.current = atBottom
      // 停在底部时不打扰阅读；往上翻才浮出
      setShowJump(!atBottom)
      markSessionRead()
    }
    onScroll()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [markSessionRead])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        setSearchOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useLayoutEffect(() => {
    if (!stickToBottom.current) return
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, liveText, liveThinking, approvals, streaming])

  const loading = !booted || sessionLoading || (sessionsLoading && messages.length === 0)
  // 只有提示、没有对话内容时仍算空会话，欢迎卡片要保留
  const empty = !loading && !streaming && !messages.some((item) => item.kind !== 'notice')
  const visibleMessages = messages

  /** 连续的思考 + 工具调用合并成一个可整体展开的过程块；最终回答保持独立 */
  const groupedMessages = useMemo((): Array<{ key: string; item?: UiItem; group?: UiItem[] }> => {
    const groups: Array<{ key: string; item?: UiItem; group?: UiItem[] }> = []
    let process: UiItem[] = []
    const flush = (): void => {
      if (process.length === 0) return
      groups.push({ key: `process-${process[0].id}`, group: process })
      process = []
    }
    for (const item of visibleMessages) {
      if (item.kind === 'tool') {
        process.push(item)
        continue
      }
      if (item.kind === 'assistant') {
        const hasThinking = !!item.thinking.trim()
        const hasText = !!item.text.trim()
        if (hasThinking) {
          process.push(
            hasText ? { ...item, id: `${item.id}-thinking`, text: '' } : item
          )
        }
        if (hasText) {
          flush()
          groups.push({
            key: item.id,
            item: hasThinking ? { ...item, thinking: '' } : item
          })
        } else if (!hasThinking) {
          flush()
          groups.push({ key: item.id, item })
        }
        continue
      }
      flush()
      groups.push({ key: item.id, item })
    }
    flush()
    return groups
  }, [visibleMessages])

  /** 跳到最新：滚到底部并恢复自动跟随 */
  const jumpToLatest = (): void => {
    const el = scrollRef.current
    if (!el) return
    stickToBottom.current = true
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    setShowJump(false)
  }

  return (
    <>
      <div className="chat-area">
        <MessageSearch
          messages={visibleMessages}
          scrollRef={scrollRef}
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
        />
        <MessageRail messages={visibleMessages} scrollRef={scrollRef} />
        <div className="chat-scroll" ref={scrollRef} onPointerDown={markSessionRead} onClick={markSessionRead}>
          <div className="chat-column">
            {loading ? (
              <SessionLoading />
            ) : empty ? (
              <>
                <EmptyState />
                {groupedMessages.map(({ key, item, group }) => (
                  group ? <ProcessGroup key={key} items={group} /> : <MessageView key={key} item={item!} />
                ))}
              </>
            ) : (
              <>
                {groupedMessages.map(({ key, item, group }) => (
                  group ? <ProcessGroup key={key} items={group} /> : <MessageView key={key} item={item!} />
                ))}
                {streaming ? <LiveMessage /> : null}
                {approvals.map((request) => (
                  <ApprovalCard key={request.requestId} request={request} />
                ))}
              </>
            )}
          </div>
        </div>
        {/* 往上翻历史时浮出，一键跳到最新消息 */}
        {showJump ? (
          <button className="chat-jump" type="button" title="跳到最新消息" onClick={jumpToLatest}>
            <Icon name="arrow-down" size={12} />
            跳到最新
          </button>
        ) : null}
      </div>
      <div className="composer-wrap">
        <div className="composer-mask" />
        <SubagentStrip />
        <Composer />
        <StatusBar />
      </div>
    </>
  )
}
