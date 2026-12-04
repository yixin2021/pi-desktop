import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '../store/app-store'
import { Icon } from './Icon'

interface Command {
  id: string
  label: string
  hint: string
  icon: string
  shortcut?: string
  run: () => void
}

export function CommandPalette({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): ReactElement | null {
  const currentSession = useAppStore((state) =>
    state.active ? state.slices[state.active]?.session ?? null : null
  )
  const settingsOpen = useAppStore((state) => state.settingsOpen)
  const runningSessions = useAppStore(
    useShallow((state) => {
      const keys: string[] = []
      for (const [path, slice] of Object.entries(state.slices)) {
        const id = slice.session?.file ?? slice.session?.id
        if (slice.streaming && id) keys.push(`${path}\u0000${id}`)
      }
      return keys
    })
  )
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const commands = useMemo<Command[]>(() => {
    const state = useAppStore.getState()
    const items: Command[] = [
      {
        id: 'new',
        label: '新建会话',
        hint: '在当前或默认工作区开始新会话',
        icon: 'plus',
        shortcut: '⌘N',
        run: () => void state.openNewSession()
      },
      {
        id: 'focus',
        label: '聚焦输入框',
        hint: '回到对话输入框',
        icon: 'message',
        run: () => state.focusComposer()
      },
      {
        id: 'chat',
        label: '切换到对话',
        hint: '显示主对话视图',
        icon: 'message',
        run: () => state.setMainView('chat')
      },
      {
        id: 'trace',
        label: '切换到轨迹',
        hint: '查看本会话执行轨迹',
        icon: 'thought',
        run: () => state.setMainView('trace')
      },
      {
        id: 'artifacts',
        label: '切换到产物',
        hint: '查看本会话改动文件',
        icon: 'box',
        run: () => state.setMainView('artifacts')
      },
      {
        id: 'subagents',
        label: '切换到子代理',
        hint: '查看子代理运行状态',
        icon: 'users',
        run: () => state.setMainView('subagents')
      },
      {
        id: 'file-panel',
        label: '切换文件面板',
        hint: '打开或关闭右侧文件面板',
        icon: 'sidebar',
        run: () => state.toggleFilePanel()
      },
      {
        id: 'sidebar',
        label: '切换会话栏',
        hint: '收起或展开左侧会话栏',
        icon: 'sidebar',
        run: () => state.toggleSidebar()
      },
      {
        id: 'settings',
        label: '打开设置',
        hint: '模型、技能、插件与关于',
        icon: 'gear',
        run: () => (settingsOpen ? state.closeSettings() : state.openSettings())
      }
    ]
    if (currentSession?.file && !currentSession.draft) {
      const sessionKey = `${state.active ?? ''}\u0000${currentSession.file}`
      items.push(
        {
          id: 'branch',
          label: '从当前会话创建分支',
          hint: '把当前轮次分叉成新会话',
          icon: 'git-branch',
          run: () => state.branchSessionFromFile(currentSession.file!)
        },
        {
          id: 'archive',
          label: '归档当前会话',
          hint: runningSessions.includes(sessionKey)
            ? '当前会话仍在运行，归档会停止工作'
            : '从会话列表移出',
          icon: 'archive',
          run: () => state.archiveSession(currentSession.file!)
        }
      )
    }
    return items
  }, [currentSession, settingsOpen, runningSessions])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return commands
    return commands.filter((item) => `${item.label} ${item.hint} ${item.id}`.toLowerCase().includes(needle))
  }, [commands, query])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setSelected(0)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    setSelected(0)
  }, [query])

  if (!open) return null

  const run = (command: Command | undefined): void => {
    if (!command) return
    onClose()
    command.run()
  }

  return (
    <div className="modal-overlay command-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <div className="command-palette" role="dialog" aria-modal="true" aria-label="命令面板">
        <div className="command-search">
          <Icon name="search" size={15} />
          <input
            ref={inputRef}
            value={query}
            placeholder="输入命令…"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setSelected((value) => (value + 1) % Math.max(1, filtered.length))
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setSelected((value) => (value - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length))
              } else if (event.key === 'Enter') {
                event.preventDefault()
                run(filtered[selected])
              } else if (event.key === 'Escape') {
                event.preventDefault()
                onClose()
              }
            }}
          />
          <span className="command-esc">ESC</span>
        </div>
        <div className="command-list">
          {filtered.length > 0 ? (
            filtered.map((command, index) => (
              <button
                key={command.id}
                className={`command-item ${index === selected ? 'is-selected' : ''}`}
                type="button"
                onMouseEnter={() => setSelected(index)}
                onClick={() => run(command)}
              >
                <span className="command-icon"><Icon name={command.icon} size={15} /></span>
                <span className="command-copy">
                  <span className="command-label">{command.label}</span>
                  <span className="command-hint">{command.hint}</span>
                </span>
                {command.shortcut ? <span className="command-shortcut">{command.shortcut}</span> : null}
              </button>
            ))
          ) : (
            <div className="command-empty">没有匹配的命令</div>
          )}
        </div>
      </div>
    </div>
  )
}
