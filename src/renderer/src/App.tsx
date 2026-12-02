import { useEffect, type ReactElement } from 'react'
import { startI18n } from './lib/i18n'
import { useAppStore, useWorkspace, workspaceLabel, workspaceName } from './store/app-store'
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
import { ArtifactsPanel } from './components/ArtifactsPanel'
import { UpdateNotice } from './components/UpdateNotice'
import { PiLogo } from './components/PiLogo'
import { collectArtifacts } from './lib/artifacts'

function Header(): ReactElement {
  const active = useAppStore((state) => state.active)
  const scratchWorkspace = useAppStore((state) => state.scratchWorkspace)
  const toggleFilePanel = useAppStore((state) => state.toggleFilePanel)
  const filePanelOpen = useAppStore((state) => state.filePanelOpen)
  const { session, messages, streaming } = useWorkspace()
  const mainView = useAppStore((state) => state.mainView)
  const setMainView = useAppStore((state) => state.setMainView)
  const traceRunning = useAppStore((state) =>
    state.active ? (state.slices[state.active]?.trace ?? []).some((item) => item.running) : false
  )
  const artifactCount = useAppStore((state) =>
    state.active ? collectArtifacts(state.slices[state.active]?.messages ?? []).length : 0
  )

  const firstUser = messages.find((item) => item.kind === 'user')
  const fallback = firstUser && firstUser.kind === 'user' ? firstUser.text.replace(/\s+/g, ' ') : '新会话'
  const title = session?.name || (fallback.length > 42 ? `${fallback.slice(0, 42)}…` : fallback)
  // 默认工作区不属于任何项目，用统一名称而不是目录名
  const workspaceLabelText = workspaceLabel(active, scratchWorkspace)

  return (
    <header className="main-header">
      <div className="header-row">
        <div className="header-title">
          <span className="header-name" title={title}>
            {title}
          </span>
        </div>
        <div className="header-actions">
          <span className="header-path" title={active ?? ''}>
            {workspaceLabelText}
          </span>
          {streaming ? (
            <span className="run-badge">
              <span className="spinner" />
              运行中
            </span>
          ) : null}
          <button
            className={`icon-button ${filePanelOpen ? 'is-active' : ''}`}
            type="button"
            title="文件与目录"
            onClick={toggleFilePanel}
          >
            <Icon name="panel" size={15} />
          </button>
        </div>
      </div>
      {/* 主区域视图切换：对话 / 执行轨迹 */}
      <div className="header-tabs">
        <button
          className={`header-tab ${mainView === 'chat' ? 'is-active' : ''}`}
          type="button"
          onClick={() => setMainView('chat')}
        >
          对话
        </button>
        <button
          className={`header-tab ${mainView === 'trace' ? 'is-active' : ''}`}
          type="button"
          onClick={() => setMainView('trace')}
        >
          轨迹
          {traceRunning ? <span className="header-tab-dot" /> : null}
        </button>
        <button
          className={`header-tab ${mainView === 'subagents' ? 'is-active' : ''}`}
          type="button"
          onClick={() => setMainView('subagents')}
        >
          子代理
        </button>
        <button
          className={`header-tab ${mainView === 'artifacts' ? 'is-active' : ''}`}
          type="button"
          title="本会话改过的文件"
          onClick={() => setMainView('artifacts')}
        >
          产物
          {artifactCount > 0 ? <span className="header-tab-count">{artifactCount}</span> : null}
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
        <h1>Pi Desktop</h1>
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
  const init = useAppStore((state) => state.init)
  const openNewSession = useAppStore((state) => state.openNewSession)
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

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'n') {
        event.preventDefault()
        openNewSession()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openNewSession])

  if (!initialized) return <div className="boot-splash" />
  if (!active)
    return (
      <div className="app">
        <div className="app-main is-welcome">
          <Welcome />
        </div>
        <SettingsPanel />
        <UpdateNotice />
      </div>
    )

  return (
    <div className="app">
      <AppRail />
      <div className={`app-main ${sidebarCollapsed ? 'is-sidebar-collapsed' : ''}`}>
        <Sidebar />
        <main className="main">
          <Header />
          <div className="main-body">
            <div className="chat-main">
              {mainView === 'trace' ? (
                <TracePanel />
              ) : mainView === 'subagents' ? (
                <SubagentsPanel />
              ) : mainView === 'artifacts' ? (
                <ArtifactsPanel />
              ) : (
                <ChatView />
              )}
            </div>
            <FilePanel key={active ?? 'none'} />
          </div>
        </main>
      </div>
      <SelectionQuote />
      <SettingsPanel />
      <ToolsDialog />
      <UpdateNotice />
    </div>
  )
}
