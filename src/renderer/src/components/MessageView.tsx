import { useEffect, useRef, useState, type ReactElement } from 'react'
import { useAppStore } from '../store/app-store'
import type {
  AssistantItem,
  ContextItem,
  NoticeItem,
  TurnItem,
  UiItem,
  UserItem
} from '../../../shared/protocol'
import { Icon } from './Icon'
import { Markdown } from './Markdown'
import { DiffView } from './DiffView'
import { ToolCard } from './ToolCard'
import { formatDuration } from '../lib/duration'
import { formatTokens } from '../lib/format'

function UserMessage({ item }: { item: UserItem }): ReactElement {
  const editUserMessage = useAppStore((state) => state.editUserMessage)
  const openFilePanel = useAppStore((state) => state.openFilePanel)
  const [copied, setCopied] = useState(false)
  const refs = item.refs ?? []

  const copy = (): void => {
    void navigator.clipboard
      ?.writeText(item.text)
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1200)
      })
      .catch(() => undefined)
  }

  return (
    <div className="msg user">
      {refs.length > 0 ? (
        <div className="user-refs">
          {refs.map((ref) => (
            <button
              key={ref.id}
              className={`user-ref ref-${ref.kind}`}
              type="button"
              title={ref.path || ref.relPath || ref.quote || ref.label}
              onClick={() => {
                if (ref.relPath) openFilePanel(ref.relPath)
              }}
            >
              {ref.kind === 'image' && ref.dataUrl ? (
                <img className="user-ref-thumb" src={ref.dataUrl} alt={ref.label} />
              ) : (
                <Icon name={ref.kind === 'quote' ? 'quote' : 'file'} size={11} />
              )}
              <span>{ref.label}</span>
            </button>
          ))}
        </div>
      ) : null}
      {item.text.trim() ? <div className="user-bubble">{item.text}</div> : null}
      <div className="user-actions">
        <button type="button" title="复制" onClick={copy}>
          <Icon name={copied ? 'check' : 'copy'} size={12} />
          {copied ? '已复制' : '复制'}
        </button>
        <button type="button" title="编辑" onClick={() => editUserMessage(item.id)}>
          <Icon name="pencil" size={12} />
          编辑
        </button>
      </div>
    </div>
  )
}

function ThinkingBlock({ text }: { text: string }): ReactElement {
  const [open, setOpen] = useState(false)
  const bodyRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = bodyRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [text, open])

  return (
    <div className={`thinking ${open ? 'is-open' : ''}`}>
      <button className="thinking-row" type="button" onClick={() => setOpen(!open)}>
        <Icon name="thought" size={14} />
        <span>思考过程</span>
        <span className="thinking-dot" />
        <span className="thinking-live-line">{text.replace(/\s+/g, ' ').trim().slice(-120)}</span>
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size={12} />
      </button>
      <div className="thinking-body" ref={bodyRef} hidden={!open}>
        {text}
      </div>
    </div>
  )
}

function AssistantMessage({ item, streaming }: { item: AssistantItem; streaming?: boolean }): ReactElement {
  return (
    <div className="msg assistant">
      <div className="assistant-body">
        {item.thinking.trim() ? <ThinkingBlock text={item.thinking} /> : null}
        {item.text.trim() ? <Markdown text={item.text} /> : null}
        {streaming ? <span className="caret" /> : null}
      </div>
    </div>
  )
}

function TurnFiles({ item }: { item: TurnItem }): ReactElement | null {
  const workspace = useAppStore((state) => state.active)
  const openFilePanel = useAppStore((state) => state.openFilePanel)
  const referenceFiles = useAppStore((state) => state.referenceFiles)
  const [openPath, setOpenPath] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; path: string } | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!menu) return
    const close = (event: Event): void => {
      if (menuRef.current?.contains(event.target as Node)) return
      setMenu(null)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMenu(null)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
    }
  }, [menu])

  if (!item.files || item.files.length === 0) return null

  const relative = (path: string): string => {
    if (workspace && path.startsWith(workspace)) return path.slice(workspace.length).replace(/^[/\\]/, '')
    const parts = path.split(/[/\\]/)
    return parts.slice(-2).join('/')
  }

  const absolute = (path: string): string => {
    if (path.startsWith('/')) return path
    return workspace ? `${workspace.replace(/\/$/, '')}/${path}` : path
  }

  return (
    <div className="turn-files">
      <div className="turn-files-head">
        <span>{`变更文件 · ${item.files.length}`}</span>
      </div>
      {item.files.map((file) => (
        <div className="turn-file" key={file.path}>
          <div
            className="turn-file-row"
            role="button"
            tabIndex={0}
            onClick={() => openFilePanel(file.path)}
            onContextMenu={(event) => {
              event.preventDefault()
              event.stopPropagation()
              setMenu({ x: event.clientX, y: event.clientY, path: file.path })
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                openFilePanel(file.path)
              }
            }}
          >
            <Icon name="file" size={12} />
            <span className="turn-file-path mono">{relative(file.path)}</span>
            <span className={`tag ${file.status === 'added' ? 'is-accent' : ''}`}>
              {file.status === 'added' ? '新增' : '修改'}
            </span>
            <span className="diff-add">+{file.additions}</span>
            <span className="diff-del">−{file.deletions}</span>
            <button
              className="turn-file-toggle"
              type="button"
              onClick={(event) => {
                event.stopPropagation()
                setOpenPath(openPath === file.path ? null : file.path)
              }}
            >
              {openPath === file.path ? '收起' : 'Diff'}
            </button>
          </div>
          {openPath === file.path && file.patch ? (
            <DiffView
              diff={{
                path: file.path,
                patch: file.patch,
                additions: file.additions,
                deletions: file.deletions
              }}
              cwd={workspace}
            />
          ) : null}
        </div>
      ))}

      {menu ? (
        <div
          ref={menuRef}
          className="session-menu turn-file-menu"
          style={{
            left: Math.max(8, Math.min(menu.x, window.innerWidth - 200)),
            top: Math.max(8, Math.min(menu.y, window.innerHeight - 164))
          }}
        >
          <button
            type="button"
            onClick={() => {
              referenceFiles([relative(menu.path)])
              setMenu(null)
            }}
          >
            <Icon name="file" size={13} />
            引用到对话
          </button>
          <button
            type="button"
            onClick={() => {
              openFilePanel(menu.path)
              setMenu(null)
            }}
          >
            <Icon name="panel" size={13} />
            在文件面板打开
          </button>
          <button
            type="button"
            onClick={() => {
              void window.pi.showInFolder(absolute(menu.path))
              setMenu(null)
            }}
          >
            <Icon name="folder" size={13} />
            在 Finder 中显示
          </button>
          <button
            type="button"
            onClick={() => {
              setOpenPath(openPath === menu.path ? null : menu.path)
              setMenu(null)
            }}
          >
            <Icon name="file" size={13} />
            {openPath === menu.path ? '收起 Diff' : '展开 Diff'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

function TurnSummary({ item }: { item: TurnItem }): ReactElement {
  const tokens = formatTokens(item.tokens)
  const seconds = item.durationMs > 0 ? formatDuration(item.durationMs) : '—'
  const time = new Date(item.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  const branchSession = useAppStore((state) => state.branchSession)
  return (
    <div className="turn-summary">
      <Icon name="clock" size={12} />
      <span>{tokens} tokens</span>
      <span className="turn-dot" />
      <span>{seconds}</span>
      <span className="turn-dot" />
      <span>{time}</span>
      <button
        className="turn-branch"
        type="button"
        title="从这一轮创建分支"
        onClick={() => branchSession(item.entryId)}
      >
        <Icon name="git-branch" size={12} />
        分支
      </button>
      <TurnFiles item={item} />
    </div>
  )
}

function Notice({ item }: { item: NoticeItem }): ReactElement {
  const icon = item.level === 'error' ? 'alert' : item.level === 'warn' ? 'alert' : 'sparkle'
  return (
    <div className={`notice is-${item.level}`}>
      <Icon name={icon} size={13} />
      <span>{item.text}</span>
    </div>
  )
}

const CONTEXT_GROUP_LABELS: Record<string, string> = {
  instructions: '提示词',
  skills: '技能',
  prompts: '提示模板',
  extensions: '扩展',
  tools: '工具'
}

const CONTEXT_GROUP_ICONS: Record<string, string> = {
  instructions: 'book',
  skills: 'sparkle',
  prompts: 'message',
  extensions: 'box',
  tools: 'wrench'
}

function ContextSummary({ item }: { item: ContextItem }): ReactElement {
  // 默认收起，只留一行标题，避免新会话被上下文清单淹没
  const [expanded, setExpanded] = useState(false)
  const label = CONTEXT_GROUP_LABELS[item.group] ?? item.group
  const icon = CONTEXT_GROUP_ICONS[item.group] ?? 'layers'
  // 摘要里去掉 Markdown 记号，只留能读懂的一句话
  const preview = (item.blocks ?? [])
    .map((block) =>
      block.body
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/^\s{0,3}#{1,6}\s*/gm, '')
        .replace(/^\s{0,3}[-*+]\s+/gm, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .join(' ')
    .slice(0, 160)
  // 收起态只留一行：标题 + 一句摘要，和工具调用行保持同样的阅读节奏
  const brief = item.blocks?.length ? preview : item.items.join(', ').slice(0, 160)
  return (
    <div className="context-summary">
      <button
        className="context-summary-head"
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
      >
        <span className="context-icon">
          <Icon name={icon} size={15} />
        </span>
        <span className="context-title">{label}</span>
        <span className="context-sep" />
        <span className="context-brief">{brief}</span>
        <span className="context-meta">
          <Icon
            name={expanded ? 'chevron-down' : 'chevron-right'}
            size={12}
            className="context-chevron"
          />
        </span>
      </button>
      {expanded ? (
        <div className="context-detail">
          {item.blocks?.length ? (
            <div className="context-blocks">
              {item.blocks.map((block) => (
                <div className="context-block" key={block.title}>
                  <span className="context-block-label">{block.title}</span>
                  <pre>{block.body}</pre>
                </div>
              ))}
            </div>
          ) : null}
          {item.items.length > 0 && !item.blocks?.length
            ? item.items.map((value) => (
                <span className="context-chip" key={value} title={value}>
                  {value}
                </span>
              ))
            : null}
        </div>
      ) : null}
    </div>
  )
}

export function MessageView({ item }: { item: UiItem }): ReactElement {
  // data-item-id 供轨迹面板「在对话中定位」用，包一层不影响原样式
  return (
    <div className="msg-anchor" data-item-id={item.id}>
      <MessageBody item={item} />
    </div>
  )
}

function processPreview(item: UiItem): string {
  if (item.kind === 'assistant') return item.text.trim() || item.thinking.replace(/\s+/g, ' ').trim()
  if (item.kind !== 'tool') return ''
  const args = item.args as Record<string, unknown> | undefined
  if (args && typeof args === 'object') {
    const value = args.command ?? args.path ?? args.file_path ?? args.pattern ?? args.query ?? args.url ?? args.name
    if (typeof value === 'string') return value.replace(/\s+/g, ' ').trim()
  }
  return item.toolName
}

export function ProcessGroup({ items }: { items: UiItem[] }): ReactElement {
  const [expanded, setExpanded] = useState(false)
  const thinkingCount = items.filter((item) => item.kind === 'assistant').length
  const toolCount = items.length - thinkingCount
  const running = items.some(
    (item) => item.kind === 'tool' && item.status === 'running'
  )
  const hasError = items.some((item) => item.kind === 'tool' && item.isError)
  const last = items[items.length - 1]
  const preview = processPreview(last)
  const summary = running
    ? '进行中'
    : hasError
      ? '有调用失败'
      : `${thinkingCount} 次思考 + ${toolCount} 次调用`

  return (
    <div className={`process-group ${expanded ? 'is-open' : ''}`}>
      <button
        className="process-group-head"
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="process-group-icon">
          <Icon name="thought" size={14} />
        </span>
        <span className="process-label">处理过程</span>
        <span className="process-group-dot" />
        <span className="process-preview">{preview}</span>
        <span className="process-meta">{summary}</span>
        <Icon name={expanded ? 'chevron-down' : 'chevron-right'} size={12} />
      </button>
      {expanded ? (
        <div className="process-group-body">
          {items.map((item) => (
            <MessageView key={item.id} item={item} />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function MessageBody({ item }: { item: UiItem }): ReactElement {
  switch (item.kind) {
    case 'user':
      return <UserMessage item={item} />
    case 'assistant':
      return <AssistantMessage item={item} />
    case 'tool':
      return (
        <div className="msg tool-msg">
          <ToolCard item={item} />
        </div>
      )
    case 'turn':
      return <TurnSummary item={item} />
    case 'notice':
      return <Notice item={item} />
    case 'context':
      return <ContextSummary item={item} />
    default:
      return <></>
  }
}
