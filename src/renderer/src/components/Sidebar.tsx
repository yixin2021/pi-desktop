import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactElement } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore, sessionKey, workspaceLabel, workspaceName } from '../store/app-store'
import type { SessionMeta } from '../../../shared/protocol'
import { Icon } from './Icon'
import { PiLogo } from './PiLogo'

function relativeTime(ts?: number): string {
  if (!ts) return ''
  const diff = Date.now() - ts
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  const date = new Date(ts)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  }
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) return '昨天'
  return `${date.getMonth() + 1}-${String(date.getDate()).padStart(2, '0')}`
}

function sessionTitle(item: SessionMeta): string {
  if (item.draft) return '新会话'
  if (item.name) return item.name
  const first = (item.firstMessage ?? '').replace(/\s+/g, ' ').trim()
  if (!first) return '空会话'
  return first
}

export function Sidebar(): ReactElement {
  const active = useAppStore((state) => state.active)
  const recentWorkspaces = useAppStore((state) => state.recentWorkspaces)
  const chooseWorkspace = useAppStore((state) => state.chooseWorkspace)
  const switchWorkspace = useAppStore((state) => state.switchWorkspace)
  const closeWorkspace = useAppStore((state) => state.closeWorkspace)
  const openNewSession = useAppStore((state) => state.openNewSession)
  const createSession = useAppStore((state) => state.createSession)
  const openSession = useAppStore((state) => state.openSession)
  const openSessionAndRead = useAppStore((state) => state.openSessionAndRead)
  const renameSessionFile = useAppStore((state) => state.renameSessionFile)
  const branchSessionFromFile = useAppStore((state) => state.branchSessionFromFile)
  const archiveSession = useAppStore((state) => state.archiveSession)
  const deleteSessionFile = useAppStore((state) => state.deleteSessionFile)
  const retrySessions = useAppStore((state) => state.retrySessions)
  const scratchWorkspace = useAppStore((state) => state.scratchWorkspace)
  const setRecentWorkspaces = useAppStore((state) => state.setRecentWorkspaces)

  const allSessions = useAppStore((state) => state.allSessions)
  const sessionsLoaded = useAppStore((state) => state.sessionsLoaded)
  const sidebarMode = useAppStore((state) => state.sidebarMode)
  const setSidebarMode = useAppStore((state) => state.setSidebarMode)
  const setSidebarWidth = useAppStore((state) => state.setSidebarWidth)
  const toggleSidebar = useAppStore((state) => state.toggleSidebar)
  const status = useAppStore(
    useShallow((state) => {
      const map: Record<string, boolean> = {}
      for (const path of state.recentWorkspaces) {
        map[path] = state.slices[path]?.streaming === true
      }
      return map
    })
  )

  /** 会话级标记：未读结果 / 正在等授权 */
  const sessionFlags = useAppStore(
    useShallow((state) => {
      const map: Record<string, 'unread' | 'approval'> = {}
      for (const key of Object.keys(state.pendingApprovalSessions)) map[key] = 'approval'
      for (const key of Object.keys(state.unreadSessions)) {
        if (!map[key]) map[key] = 'unread'
      }
      return map
    })
  )

  /** 正在跑的会话：键为「工作区 + 文件/id」，草稿会话用 id 兜底 */
  const runningSessions = useAppStore(
    useShallow((state) => {
      const map: Record<string, true> = {}
      for (const [path, slice] of Object.entries(state.slices)) {
        if (!slice.streaming) continue
        const id = slice.session?.file ?? slice.session?.id
        if (id) map[sessionKey(path, id)] = true
      }
      return map
    })
  )

  const activeSessionsError = useAppStore((state) =>
    state.active ? state.slices[state.active]?.sessionsError ?? null : null
  )
  const currentSession = useAppStore((state) =>
    state.active ? state.slices[state.active]?.session ?? null : null
  )

  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const query = search.trim().toLowerCase()
  /** 合并模式：平铺当前已打开项目的会话，按最近修改时间排序 */
  const openWorkspaces = useMemo(
    () => new Set([...recentWorkspaces, ...(active ? [active] : [])]),
    [recentWorkspaces, active]
  )
  const flatSessions = useMemo(() => {
    const seen = new Set<string>()
    return allSessions
      .filter((item) => {
        if (!openWorkspaces.has(item.cwd)) return false
        const key = item.file ?? item.id
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0))
  }, [allSessions, openWorkspaces])
  const results = useMemo(() => {
    if (!query) return []
    const seen = new Set<string>()
    const matches: SessionMeta[] = []
    for (const item of allSessions) {
      // 还没落盘的草稿没有文件可打开，搜索里不列出来
      if (item.draft) continue
      const key = item.file ?? item.id
      if (seen.has(key)) continue
      seen.add(key)
      const haystack = `${item.name ?? ''} ${item.firstMessage ?? ''} ${item.cwd}`
      if (haystack.toLowerCase().includes(query)) matches.push(item)
    }
    return matches.slice(0, 60)
  }, [allSessions, query])

  const closeSearch = (): void => {
    setSearchOpen(false)
    setSearch('')
  }

  const openSearchResult = async (item: SessionMeta): Promise<void> => {
    if (!item.file) return
    if (item.cwd !== active) await switchWorkspace(item.cwd)
    openSession(item.file)
    closeSearch()
  }

  /**
   * 点会话项：先切到该会话所属项目再打开。
   * 不切的话 openSession 会拿旧工作区去开，右侧文件树也就停在旧项目上。
   * 同时清掉未读标记——用户既然点开了，就算看过了。
   */
  const openSessionInProject = (item: SessionMeta): void => {
    // 草稿就是当前正在看的会话，还没有文件可打开
    if (!item.file || item.draft) return
    const target = item.cwd || active
    if (!target) return
    if (item.cwd && item.cwd !== active) {
      openSessionAndRead(item.cwd, item.file)
      return
    }
    openSessionAndRead(target, item.file)
  }

  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(active ? [active] : []))
  /** 默认展开全部会话；用户可主动收起某个项目 */
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<{ file: string; value: string } | null>(null)
  const [menu, setMenu] = useState<{
    x: number
    y: number
    file: string
    name: string
    title: string
  } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ file: string; title: string } | null>(null)
  const [pendingArchive, setPendingArchive] = useState<{ file: string; title: string } | null>(null)
  const [resizing, setResizing] = useState(false)
  /** 拖动排序：正在拖的项目，以及当前插入位置（下标，可等于列表长度） */
  const [drag, setDrag] = useState<{ path: string; index: number } | null>(null)
  const [dropIndex, setDropIndex] = useState<number | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const sidebarRef = useRef<HTMLElement | null>(null)

  const openMenu = (event: ReactMouseEvent, item: SessionMeta): void => {
    if (!item.file) return
    event.preventDefault()
    event.stopPropagation()
    setMenu({
      x: event.clientX,
      y: event.clientY,
      file: item.file,
      name: item.name ?? '',
      title: sessionTitle(item)
    })
  }

  /** 运行中的会话归档会中断当前工作，先确认；空闲会话直接归档 */
  const requestArchive = (file: string, title: string, running: boolean): void => {
    if (running) {
      setPendingArchive({ file, title })
      return
    }
    archiveSession(file)
  }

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

  useEffect(() => {
    if (!active) return
    setExpanded((prev) => (prev.has(active) ? prev : new Set(prev).add(active)))
  }, [active])

  useEffect(() => {
    if (!resizing) return
    const onMove = (event: MouseEvent): void => {
      const rect = sidebarRef.current?.getBoundingClientRect()
      if (!rect) return
      setSidebarWidth(event.clientX - rect.left, false)
    }
    const stop = (): void => {
      setSidebarWidth(useAppStore.getState().sidebarWidth, true)
      setResizing(false)
      document.body.classList.remove('is-sidebar-resizing')
    }
    document.body.classList.add('is-sidebar-resizing')
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', stop)
    return () => {
      document.body.classList.remove('is-sidebar-resizing')
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', stop)
    }
  }, [resizing, setSidebarWidth])

  const toggleExpanded = (path: string): void => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  const handleWorkspaceClick = (path: string): void => {
    if (path !== active) {
      // 切到别的项目时展开它；点当前项目则开/合
      void switchWorkspace(path)
      setExpanded((prev) => (prev.has(path) ? prev : new Set(prev).add(path)))
      return
    }
    toggleExpanded(path)
  }

  /** 把 from 位置的项目插到 to 位置（to 是插入点下标，可等于长度） */
  const reorderWorkspaces = (from: number, to: number): void => {
    if (from === to || from === to - 1) return
    const next = [...recentWorkspaces]
    const [moved] = next.splice(from, 1)
    if (!moved) return
    next.splice(from < to ? to - 1 : to, 0, moved)
    setRecentWorkspaces(next)
  }

  const renderSession = (item: SessionMeta): ReactElement => {
    const key = item.file ?? item.id
    const flag = item.file && !item.draft ? sessionFlags[sessionKey(item.cwd, item.file)] : undefined
    const running = runningSessions[sessionKey(item.cwd, key)] === true
    if (editing?.file === key) {
      return (
        <input
          key={key}
          className="session-rename is-sub"
          value={editing.value}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setEditing({ file: key, value: event.target.value })}
          onBlur={() => {
            if (editing) renameSessionFile(editing.file, editing.value)
            setEditing(null)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              renameSessionFile(editing.file, editing.value)
              setEditing(null)
            } else if (event.key === 'Escape') {
              event.preventDefault()
              setEditing(null)
            }
          }}
        />
      )
    }
    const openRowMenu = (event: ReactMouseEvent<HTMLButtonElement>, file: string): void => {
      event.preventDefault()
      event.stopPropagation()
      const rect = event.currentTarget.getBoundingClientRect()
      setMenu({
        x: rect.left,
        y: rect.bottom + 4,
        file,
        name: item.name ?? '',
        title: sessionTitle(item)
      })
    }
    return (
      <div
        key={key}
        className={`session-subitem ${currentSession?.file === item.file ? 'is-active' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => openSessionInProject(item)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            openSessionInProject(item)
          }
        }}
        onContextMenu={(event) => openMenu(event, item)}
        onDoubleClick={(event) => {
          event.preventDefault()
          if (item.file && !item.draft) setEditing({ file: item.file, value: item.name ?? '' })
        }}
        title={sessionTitle(item)}
      >
        <span className="session-title">{sessionTitle(item)}</span>
        {flag === 'approval' ? (
          <span className="session-flag is-approval" title="正在等待授权" />
        ) : running ? (
          <span className="session-flag is-running" title="正在运行" />
        ) : flag === 'unread' ? (
          <span className="session-flag is-unread" title="有新的结果" />
        ) : null}
        <span className="session-time">{relativeTime(item.modified)}</span>
        {item.file && !item.draft ? (
          <span className="session-actions">
            <button
              className="session-action"
              type="button"
              title="归档"
              onClick={(event) => {
                event.stopPropagation()
                requestArchive(item.file!, sessionTitle(item), running)
              }}
            >
              <Icon name="archive" size={13} />
            </button>
            <button
              className="session-action"
              type="button"
              title="更多"
              onClick={(event) => openRowMenu(event, item.file!)}
            >
              <Icon name="more" size={13} />
            </button>
          </span>
        ) : null}
      </div>
    )
  }

  /**
   * 渲染一个工作区分组。scratch=true 时表示内置默认工作区：
   * 不属于任何项目，所以没有「从列表移除」，图标与名称也不同。
   * 项目分组可拖动排序；默认工作区固定在最下面，不参与排序。
   */
  const renderWorkspaceGroup = (
    path: string,
    options: {
      scratch: boolean
      index?: number
      dragging?: boolean
      dropBefore?: boolean
      dropAfter?: boolean
    }
  ): ReactElement => {
    const running = status[path] === true
    const isActive = path === active
    const isExpanded = expanded.has(path)
    const sessions = allSessions.filter((item) => item.cwd === path)
    const sessionsLoading = sessions.length === 0 && !sessionsLoaded
    const sessionsError = isActive ? activeSessionsError : null
    const { scratch, index, dragging, dropBefore, dropAfter } = options
    const draggable = !scratch && index !== undefined
    return (
      <div
        className={[
          'ws-group',
          isActive ? 'is-active' : '',
          scratch ? 'is-scratch' : '',
          dragging ? 'is-dragging' : '',
          dropBefore ? 'is-drop-before' : '',
          dropAfter ? 'is-drop-after' : ''
        ]
          .filter(Boolean)
          .join(' ')}
        key={path}
        {...(draggable
          ? {
              draggable: true,
              onDragStart: (event: React.DragEvent<HTMLDivElement>) => {
                event.dataTransfer.effectAllowed = 'move'
                // Firefox 需要 setData 才会真正开始拖动
                event.dataTransfer.setData('text/plain', path)
                setDrag({ path, index: index! })
                setDropIndex(null)
              },
              onDragEnd: () => {
                setDrag(null)
                setDropIndex(null)
              },
              onDragOver: (event: React.DragEvent<HTMLDivElement>) => {
                if (!drag || drag.path === path) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                const rect = event.currentTarget.getBoundingClientRect()
                // 落点判定：越过中线上半区插到前面，下半区插到后面
                setDropIndex(event.clientY < rect.top + rect.height / 2 ? index! : index! + 1)
              },
              onDrop: (event: React.DragEvent<HTMLDivElement>) => {
                event.preventDefault()
                const from = drag
                const to = dropIndex
                setDrag(null)
                setDropIndex(null)
                if (!from || to === null) return
                reorderWorkspaces(from.index, to)
              }
            }
          : {})}
      >
        <div
          className={`workspace-item ${isActive ? 'is-active' : ''}`}
          role="button"
          tabIndex={0}
          title={scratch ? `默认工作区 ${path}` : path}
          onClick={() => handleWorkspaceClick(path)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              handleWorkspaceClick(path)
            }
          }}
        >
          {/* 拖动把手：只提示「可以拖」，实际拖动由整行承担，避免小目标难抓 */}
          {draggable ? (
            <span className="ws-grip" title="拖动调整项目顺序" aria-hidden="true">
              <Icon name="grip" size={12} />
            </span>
          ) : null}
          <Icon name={isExpanded ? 'folder-open' : 'folder'} size={18} />
          <span className="workspace-item-name">{scratch ? '默认工作区' : workspaceName(path)}</span>
          {/* 提醒放到每个会话上：项目级数字对不上具体哪条会话，看着就是个错数 */}
          {running ? <span className="workspace-pulse" title="正在运行" /> : null}
          <button
            className="workspace-new"
            type="button"
            title={scratch ? '在默认工作区新建会话' : '在此项目中新建会话'}
            onClick={(event) => {
              event.stopPropagation()
              void createSession({ workspace: path })
            }}
          >
            <Icon name="plus" size={13} />
          </button>
          {scratch ? null : (
            <button
              className="workspace-remove"
              type="button"
              title="从列表移除（会停止该工作区的 agent）"
              onClick={(event) => {
                event.stopPropagation()
                void closeWorkspace(path)
              }}
            >
              <Icon name="x" size={12} />
            </button>
          )}
        </div>
        {isExpanded ? (
          <div className="session-sublist">
            {sessions.length > 0 ? (
              <>
                {(collapsed.has(path) ? sessions.slice(0, 8) : sessions).map(renderSession)}
                {sessions.length > 8 ? (
                  <button
                    className="session-more"
                    type="button"
                    onClick={() =>
                      setCollapsed((prev) => {
                        const next = new Set(prev)
                        if (next.has(path)) next.delete(path)
                        else next.add(path)
                        return next
                      })
                    }
                  >
                    {collapsed.has(path) ? `还有 ${sessions.length - 8} 个会话` : '收起'}
                  </button>
                ) : null}
              </>
            ) : sessionsLoading ? (
              <div className="session-skeleton" aria-busy="true" aria-label="会话加载中">
                <span />
                <span />
                <span />
              </div>
            ) : sessionsError ? (
              <button className="session-retry" type="button" title={sessionsError} onClick={retrySessions}>
                加载失败，重试
              </button>
            ) : (
              <div className="session-sublist-empty">{running ? '会话加载中…' : '还没有会话'}</div>
            )}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <aside className={`sidebar ${resizing ? 'is-resizing' : ''}`} ref={sidebarRef}>
      <div
        className="sidebar-resizer"
        role="separator"
        aria-orientation="vertical"
        title="拖动调整侧栏宽度"
        onMouseDown={(event) => {
          event.preventDefault()
          setResizing(true)
        }}
        onDoubleClick={() => setSidebarWidth(280, true)}
      />
      <div className="sidebar-top">
        <div className="sidebar-brand" title="Pi">
          <PiLogo size={30} />
        </div>
        <button
          className="icon-button sidebar-toggle"
          type="button"
          title="收起侧栏"
          onClick={toggleSidebar}
        >
          <Icon name="sidebar" size={18} />
        </button>
      </div>

        <div className="sidebar-actions">
          <button className="new-chat" onClick={openNewSession} type="button">
            <Icon name="plus" size={15} />
            <span>新建会话</span>
          </button>
          <div
            className={`workspace-add-row ${sidebarMode === 'flat' ? 'is-flat' : ''}`}
            role="button"
            tabIndex={0}
            title={sidebarMode === 'flat' ? '已打开项目的会话，按最近修改排序' : '打开项目目录'}
            onClick={() => {
              if (sidebarMode !== 'flat') void chooseWorkspace()
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                if (sidebarMode !== 'flat') void chooseWorkspace()
              }
            }}
          >
            <span>{sidebarMode === 'flat' ? '最近' : '项目'}</span>
            <button
              className={`ws-action ${searchOpen ? 'is-active' : ''}`}
              type="button"
              title="搜索会话"
              onClick={(event) => {
                event.stopPropagation()
                if (searchOpen) closeSearch()
                else setSearchOpen(true)
              }}
            >
              <Icon name="search" size={15} />
            </button>
            <button
              className={`ws-action ${sidebarMode === 'flat' ? 'is-active' : ''}`}
              type="button"
              title={sidebarMode === 'flat' ? '切换为按项目显示' : '切换为合并显示'}
              onClick={(event) => {
                event.stopPropagation()
                setSidebarMode(sidebarMode === 'flat' ? 'grouped' : 'flat')
              }}
            >
              <Icon name={sidebarMode === 'flat' ? 'layers' : 'list'} size={15} />
            </button>
            <button
              className="ws-action"
              type="button"
              title="打开项目"
              onClick={(event) => {
                event.stopPropagation()
                void chooseWorkspace()
              }}
            >
              <Icon name="plus" size={15} />
            </button>
          </div>
          {searchOpen ? (
            <div
              className="sidebar-search"
              onBlur={(event) => {
                if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
                closeSearch()
              }}
            >
              <Icon name="search" size={14} />
              <input
                autoFocus
                value={search}
                placeholder="搜索会话"
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') closeSearch()
                }}
              />
              {search ? (
                <button type="button" title="清除" onClick={() => setSearch('')}>
                  <Icon name="x" size={12} />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="sidebar-scroll">
          {searchOpen && query ? (
            <div
              className="search-results"
              /* 点击结果时保持输入框焦点，避免失焦先收起导致点击落空 */
              onMouseDown={(event) => event.preventDefault()}
            >
              {results.length > 0 ? (
                results.map((item) => (
                  <button
                    key={item.file ?? item.id}
                    className="search-result"
                    type="button"
                    onClick={() => void openSearchResult(item)}
                    onContextMenu={(event) => openMenu(event, item)}
                    title={item.firstMessage ?? item.name ?? ''}
                  >
                    <Icon name="message" size={13} />
                    <span className="search-result-main">
                      <span className="search-result-title">{sessionTitle(item)}</span>
                      <span className="search-result-meta">
                        {workspaceLabel(item.cwd, scratchWorkspace)} · {relativeTime(item.modified)}
                      </span>
                    </span>
                  </button>
                ))
              ) : (
                <div className="session-sublist-empty">没有匹配的会话</div>
              )}
            </div>
          ) : null}
          {(!searchOpen || !query) && sidebarMode === 'flat' ? (
            <div className="flat-sessions">
              {flatSessions.length > 0 ? (
                flatSessions.map((item) => {
                  const running = runningSessions[sessionKey(item.cwd, item.file ?? item.id)] === true
                  return (
                    <div key={item.file ?? item.id} className="flat-session">
                      <button
                        className="flat-session-main"
                        type="button"
                        onClick={() => openSessionInProject(item)}
                        onContextMenu={(event) => openMenu(event, item)}
                        title={sessionTitle(item)}
                      >
                        <span className="flat-session-title">{sessionTitle(item)}</span>
                        <span className="flat-session-meta">
                          {running ? <span className="flat-running-dot" title="正在运行" /> : null}
                          {relativeTime(item.modified)}
                        </span>
                      </button>
                      {item.file ? (
                        <span className="flat-session-actions">
                          <button
                            className="session-action"
                            type="button"
                            title="归档"
                            onClick={(event) => {
                              event.stopPropagation()
                              requestArchive(item.file!, sessionTitle(item), running)
                            }}
                          >
                            <Icon name="archive" size={13} />
                          </button>
                          <button
                            className="session-action"
                            type="button"
                            title="更多"
                            onClick={(event) => {
                              const rect = event.currentTarget.getBoundingClientRect()
                              setMenu({
                                x: rect.left,
                                y: rect.bottom + 4,
                                file: item.file!,
                                name: item.name ?? '',
                                title: sessionTitle(item)
                              })
                            }}
                          >
                            <Icon name="more" size={13} />
                          </button>
                        </span>
                      ) : null}
                    </div>
                  )
                })
              ) : sessionsLoaded ? (
                <div className="session-sublist-empty">还没有会话</div>
              ) : (
                <div className="session-skeleton" aria-busy="true" aria-label="会话加载中">
                  <span />
                  <span />
                  <span />
                </div>
              )}
            </div>
          ) : null}
          {(!searchOpen || !query) && sidebarMode === 'grouped' &&
            recentWorkspaces.map((path, index) =>
              renderWorkspaceGroup(path, {
                scratch: false,
                index,
                dragging: drag?.path === path,
                dropBefore: dropIndex === index,
                dropAfter: dropIndex === index + 1 && index === recentWorkspaces.length - 1
              })
            )}
          {(!searchOpen || !query) && sidebarMode === 'grouped' && recentWorkspaces.length === 0 ? (
            <div className="workspace-empty">还没有项目</div>
          ) : null}
          {/* 默认工作区不属于任何项目，固定排在项目列表最后 */}
          {(!searchOpen || !query) && sidebarMode === 'grouped' && scratchWorkspace ? (
            renderWorkspaceGroup(scratchWorkspace, { scratch: true })
          ) : null}
        </div>

      {menu ? (
        <div
          ref={menuRef}
          className="session-menu"
          role="menu"
          style={{
            left: Math.max(8, Math.min(menu.x, window.innerWidth - 184)),
            top: Math.max(8, Math.min(menu.y, window.innerHeight - 164))
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setEditing({ file: menu.file, value: menu.title })
              setMenu(null)
            }}
          >
            <Icon name="pencil" size={13} />
            重命名
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              branchSessionFromFile(menu.file)
              setMenu(null)
            }}
          >
            <Icon name="git-branch" size={13} />
            创建分支
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const session = allSessions.find((item) => item.file === menu.file)
              requestArchive(
                menu.file,
                menu.title,
                runningSessions[sessionKey(session?.cwd ?? active ?? '', menu.file)] === true
              )
              setMenu(null)
            }}
          >
            <Icon name="archive" size={13} />
            归档
          </button>
          <div className="session-menu-sep" />
          <button
            className="is-danger"
            type="button"
            role="menuitem"
            onClick={() => {
              setPendingDelete({ file: menu.file, title: menu.title })
              setMenu(null)
            }}
          >
            <Icon name="trash" size={13} />
            永久删除
          </button>
        </div>
      ) : null}

      {pendingDelete ? (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPendingDelete(null)
          }}
        >
          <div className="modal confirm-modal" role="dialog" aria-label="永久删除会话">
            <div className="confirm-head">永久删除会话？</div>
            <p className="confirm-body">
              <span>“{pendingDelete.title}”</span> 删除后无法恢复。
            </p>
            <div className="modal-foot">
              <button className="settings-ghost" type="button" onClick={() => setPendingDelete(null)}>
                取消
              </button>
              <button
                className="settings-button is-danger"
                type="button"
                onClick={() => {
                  deleteSessionFile(pendingDelete.file)
                  setPendingDelete(null)
                }}
              >
                永久删除
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {pendingArchive ? (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPendingArchive(null)
          }}
        >
          <div className="modal confirm-modal" role="dialog" aria-label="停止并归档此聊天">
            <div className="confirm-head">停止并归档此聊天？</div>
            <p className="confirm-body">
              归档会停止所有正在进行的工作。你可以稍后在设置中恢复该聊天。
            </p>
            <div className="modal-foot">
              <button className="settings-ghost" type="button" onClick={() => setPendingArchive(null)}>
                取消
              </button>
              <button
                className="settings-button is-danger"
                type="button"
                onClick={() => {
                  archiveSession(pendingArchive.file)
                  setPendingArchive(null)
                }}
              >
                停止并归档
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  )
}
