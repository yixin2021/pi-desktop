import { useEffect, useRef, useState, type ReactElement } from 'react'
import { startI18n } from './lib/i18n'
import { useAppStore, useWorkspace, workspaceLabel, workspaceName, type ThemeMode } from './store/app-store'
import { ChatView } from './components/ChatView'
import { Icon } from './components/Icon'
import { ToolsDialog } from './components/ToolsDialog'
import { SettingsPanel } from './components/SettingsPanel'
import { Sidebar } from './components/Sidebar'
import { AppRail } from './components/AppRail'
import { FilePanel } from './components/FilePanel'
import { SelectionQuote } from './components/SelectionQuote'
import { TracePanel } from './components/TracePanel'
import { SubagentsPanel } from './components/SubagentsPanel'
import { TasksPanel } from './components/TasksPanel'
import { ArtifactsPanel } from './components/ArtifactsPanel'
import { UpdateNotice } from './components/UpdateNotice'
import { ArchiveUndoNotice } from './components/ArchiveUndoNotice'
import { CommandPalette } from './components/CommandPalette'
import { ApprovalDock } from './components/ApprovalDock'
import { PiLogo } from './components/PiLogo'
import { WorkspacePicker } from './components/WorkspacePicker'
import { collectArtifacts } from './lib/artifacts'

const MOBILE_THEME_SEQUENCE: ThemeMode[] = ['system', 'light', 'dark']
const MOBILE_THEME_LABELS: Record<ThemeMode, string> = {
  system: '跟随系统',
  light: '浅色',
  dark: '深色'
}
const MOBILE_THEME_ICONS: Record<ThemeMode, string> = {
  system: 'monitor',
  light: 'sun',
  dark: 'moon'
}

function Header(): ReactElement {
  const webRuntime = window.pi.runtime === 'web'
  const active = useAppStore((state) => state.active)
  const scratchWorkspace = useAppStore((state) => state.scratchWorkspace)
  const toggleFilePanel = useAppStore((state) => state.toggleFilePanel)
  const filePanelOpen = useAppStore((state) => state.panelState().open)
  const openBrowser = useAppStore((state) => state.openBrowser)
  const closeSidePanel = useAppStore((state) => state.closeSidePanel)
  const browserPanelOpen = useAppStore((state) => {
    const panel = state.panelState()
    return panel.open && panel.view === 'browser'
  })
  const toggleSidebar = useAppStore((state) => state.toggleSidebar)
  const { session, messages, streaming } = useWorkspace()
  const mainView = useAppStore((state) => state.mainView)
  const setMainView = useAppStore((state) => state.setMainView)
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
  const traceRunning = useAppStore((state) =>
    state.active ? (state.slices[state.active]?.trace ?? []).some((item) => item.running) : false
  )
  const artifactCount = useAppStore((state) =>
    state.active ? collectArtifacts(state.slices[state.active]?.messages ?? []).length : 0
  )
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const viewMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!viewMenuOpen) return
    const onDown = (event: MouseEvent): void => {
      if (viewMenuRef.current?.contains(event.target as Node)) return
      setViewMenuOpen(false)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setViewMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [viewMenuOpen])

  const firstUser = messages.find((item) => item.kind === 'user')
  const fallback = firstUser && firstUser.kind === 'user' ? firstUser.text.replace(/\s+/g, ' ') : '新会话'
  const title = session?.name || (fallback.length > 42 ? `${fallback.slice(0, 42)}…` : fallback)
  // 默认工作区不属于任何项目，用统一名称而不是目录名
  const workspaceLabelText = workspaceLabel(active, scratchWorkspace)
  // 新会话上方已有落点卡片，这里不再重复显示工作区名
  const conversationStarted = messages.some((item) => item.kind !== 'notice')
  const views: Array<{
    id: 'chat' | 'trace' | 'subagents' | 'tasks' | 'artifacts'
    label: string
    icon: string
    count?: number
    running?: boolean
  }> = [
    { id: 'chat', label: '对话', icon: 'message' },
    { id: 'trace', label: '轨迹', icon: 'thought', running: traceRunning },
    { id: 'tasks', label: '任务', icon: 'list' },
    { id: 'subagents', label: '子代理', icon: 'users' },
    { id: 'artifacts', label: '产物', icon: 'layers', count: artifactCount }
  ]

  return (
    <header className="main-header">
      <button
        className="icon-button mobile-menu-button"
        type="button"
        title="打开会话列表"
        onClick={toggleSidebar}
      >
        <Icon name="sidebar" size={18} />
      </button>
      <div className="header-title">
        <span className="header-name" title={title}>
          {title}
        </span>
        {conversationStarted ? (
          <span className="header-path" title={active ?? ''}>
            {workspaceLabelText}
          </span>
        ) : null}
      </div>
      <div className="header-actions">
        {streaming ? (
          <span className="run-badge">
            <span className="spinner" />
            运行中
          </span>
        ) : null}
        {webRuntime ? null : (
          <button
            className={`icon-button header-browser-button ${browserPanelOpen ? 'is-active' : ''}`}
            type="button"
            title="内置浏览器"
            onClick={() => {
              if (browserPanelOpen) closeSidePanel()
              else openBrowser()
            }}
          >
            <Icon name="globe" size={18} />
          </button>
        )}
        {/* 主区域视图切换：收进一个三点菜单，紧靠右侧侧边栏按钮 */}
        <div className="header-view" ref={viewMenuRef}>
          <button
            className={`icon-button header-view-button ${mainView !== 'chat' ? 'is-active' : ''} ${
              viewMenuOpen ? 'is-open' : ''
            }`}
            type="button"
            title="切换视图"
            aria-haspopup="menu"
            aria-expanded={viewMenuOpen}
            onClick={() => setViewMenuOpen((open) => !open)}
          >
            <Icon name="more" size={16} />
            {traceRunning ? <span className="header-view-dot" /> : null}
          </button>
          {viewMenuOpen ? (
            <div className="header-view-menu" role="menu">
              {views.map((view) => (
                <button
                  key={view.id}
                  className={mainView === view.id ? 'is-active' : ''}
                  type="button"
                  role="menuitemradio"
                  aria-checked={mainView === view.id}
                  onClick={() => {
                    setMainView(view.id)
                    setViewMenuOpen(false)
                  }}
                >
                  <Icon name={view.icon} size={14} />
                  <span className="header-view-label">{view.label}</span>
                  {view.count ? <span className="header-view-count">{view.count}</span> : null}
                  {view.running ? <span className="header-view-item-dot" /> : null}
                  {mainView === view.id ? <Icon name="check" size={13} className="header-view-check" /> : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button
          className={`icon-button header-side-panel-button ${filePanelOpen ? 'is-active' : ''}`}
          type="button"
          title="打开右侧边栏"
          onClick={toggleFilePanel}
        >
          <Icon name="sidebar" size={18} />
        </button>
        <button
          className="icon-button mobile-theme-button"
          type="button"
          title={`主题：${MOBILE_THEME_LABELS[theme]}，点击切换`}
          aria-label={`当前主题：${MOBILE_THEME_LABELS[theme]}，点击切换`}
          onClick={() => {
            const currentIndex = MOBILE_THEME_SEQUENCE.indexOf(theme)
            setTheme(MOBILE_THEME_SEQUENCE[(currentIndex + 1) % MOBILE_THEME_SEQUENCE.length])
          }}
        >
          <Icon name={MOBILE_THEME_ICONS[theme]} size={18} />
        </button>
      </div>
    </header>
  )
}

function Welcome(): ReactElement {
  const chooseWorkspace = useAppStore((state) => state.chooseWorkspace)
  const recentWorkspaces = useAppStore((state) => state.recentWorkspaces)
  const switchWorkspace = useAppStore((state) => state.switchWorkspace)
  const scratchWorkspace = useAppStore((state) => state.scratchWorkspace)

  return (
    <div className="welcome">
      {/* 欢迎页没有左侧导航栏，这里单独留一条拖拽区，窗口仍然可以拖动 */}
      <div className="welcome-drag" />
      <div className="welcome-inner">
        <div className="welcome-mark">
          <PiLogo size={30} />
        </div>
        <h1>Pi Harness</h1>
        <p>选择一个工作区开始。pi 会在这个目录里读写文件、执行命令，并在动手前征求你的同意。</p>
        <button className="welcome-button" type="button" onClick={() => void chooseWorkspace()}>
          <Icon name="folder" size={16} />
          选择工作区
        </button>
        {scratchWorkspace ? (
          <button
            className="welcome-scratch"
            type="button"
            title={scratchWorkspace}
            onClick={() => void switchWorkspace(scratchWorkspace)}
          >
            <Icon name="folder" size={14} />
            先用默认工作区（不属于任何项目）
          </button>
        ) : null}
        {recentWorkspaces.length > 0 ? (
          <div className="welcome-recents">
            <span className="welcome-recents-label">最近</span>
            {recentWorkspaces.slice(0, 5).map((item) => (
              <button
                key={item}
                type="button"
                className="welcome-recent"
                title={item}
                onClick={() => void switchWorkspace(item)}
              >
                {workspaceName(item)}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default function App(): ReactElement {
  const webRuntime = window.pi.runtime === 'web'
  const init = useAppStore((state) => state.init)
  const openNewSession = useAppStore((state) => state.openNewSession)
  const focusComposer = useAppStore((state) => state.focusComposer)
  const toggleFilePanel = useAppStore((state) => state.toggleFilePanel)
  const openSidePanel = useAppStore((state) => state.openSidePanel)
  const openBrowser = useAppStore((state) => state.openBrowser)
  const toggleSidebar = useAppStore((state) => state.toggleSidebar)
  const setMainView = useAppStore((state) => state.setMainView)
  const active = useAppStore((state) => state.active)
  const recentWorkspaces = useAppStore((state) => state.recentWorkspaces)
  const initialized = useAppStore((state) => state.initialized)
  const locale = useAppStore((state) => state.locale)
  const mainView = useAppStore((state) => state.mainView)
  const sidebarCollapsed = useAppStore((state) => state.sidebarCollapsed)
  // 未读 + 待审批的会话数（同一会话只算一次），同步到 macOS Dock 角标
  const attentionCount = useAppStore(
    (state) => new Set([...Object.keys(state.unreadSessions), ...Object.keys(state.pendingApprovalSessions)]).size
  )
  const [commandOpen, setCommandOpen] = useState(false)

  useEffect(() => {
    void init()
  }, [init])

  useEffect(() => startI18n(locale), [locale])

  useEffect(() => {
    try {
      window.pi.setBadgeCount(attentionCount)
    } catch {
      // 角标失败不影响主流程
    }
  }, [attentionCount])

  // 点系统通知：切到对应项目并打开那个会话
  useEffect(() => {
    return window.pi.onNotifyClick((target) => {
      if (!target.sessionFile) return
      useAppStore.getState().openSessionAndRead(target.workspace, target.sessionFile)
    })
  }, [])

  // 插件或外部入口直接调用 browserOpen/browserNavigate 时，主进程会请求展开面板。
  useEffect(() => {
    return window.pi.onBrowserOpenRequest(() => {
      useAppStore.getState().openSidePanel('browser')
    })
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      if (mod && key === 'k') {
        event.preventDefault()
        setCommandOpen((open) => !open)
      } else if (mod && key === 'n') {
        event.preventDefault()
        openNewSession()
      } else if (mod && !event.shiftKey && key === 'b') {
        event.preventDefault()
        toggleSidebar()
      } else if (mod && key === 'j') {
        event.preventDefault()
        if (webRuntime) toggleFilePanel()
        else openSidePanel('home')
      } else if (mod && event.shiftKey && key === 'l') {
        event.preventDefault()
        focusComposer()
      } else if (mod && event.shiftKey && key === '1') {
        event.preventDefault()
        setMainView('chat')
      } else if (mod && event.shiftKey && key === '2') {
        event.preventDefault()
        setMainView('trace')
      } else if (mod && event.shiftKey && key === '3') {
        event.preventDefault()
        setMainView('subagents')
      } else if (mod && event.shiftKey && key === '4') {
        event.preventDefault()
        setMainView('artifacts')
      } else if (mod && key === '`') {
        if (webRuntime) {
          event.preventDefault()
          return
        }
        event.preventDefault()
        openSidePanel('terminal')
      } else if (mod && event.shiftKey && key === 'b') {
        if (webRuntime) {
          event.preventDefault()
          return
        }
        event.preventDefault()
        openBrowser()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    openNewSession,
    focusComposer,
    openSidePanel,
    openBrowser,
    toggleFilePanel,
    toggleSidebar,
    setMainView,
    webRuntime
  ])

  if (!initialized) return <div className="boot-splash" />
  if (!active)
    return (
      <div className="app">
        <div className="app-main is-welcome">
          <Welcome />
        </div>
        <SettingsPanel />
        <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
        {webRuntime ? <WorkspacePicker /> : null}
        <UpdateNotice />
        <ArchiveUndoNotice />
      </div>
    )

  return (
    <div className="app">
      <AppRail />
      <div className={`app-main ${sidebarCollapsed ? 'is-sidebar-collapsed' : ''}`}>
        <Sidebar onOpenSearch={() => setCommandOpen(true)} />
        {!sidebarCollapsed ? (
          <button
            className="mobile-sidebar-scrim"
            type="button"
            aria-label="关闭会话列表"
            onClick={toggleSidebar}
          />
        ) : null}
        <main className="main">
          <Header />
          <div className="main-body">
            <div className="chat-main">
              {mainView === 'trace' ? (
                <>
                  <TracePanel />
                  <ApprovalDock />
                </>
              ) : mainView === 'subagents' ? (
                <>
                  <SubagentsPanel />
                  <ApprovalDock />
                </>
              ) : mainView === 'tasks' ? (
                <>
                  <TasksPanel />
                  <ApprovalDock />
                </>
              ) : mainView === 'artifacts' ? (
                <>
                  <ArtifactsPanel />
                  <ApprovalDock />
                </>
              ) : (
                <ChatView />
              )}
            </div>
            <FilePanel commandPaletteOpen={commandOpen} />
          </div>
        </main>
      </div>
      <SelectionQuote />
      <SettingsPanel />
      {webRuntime ? <WorkspacePicker /> : null}
      <ToolsDialog />
      <UpdateNotice />
      <ArchiveUndoNotice />
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  )
}
