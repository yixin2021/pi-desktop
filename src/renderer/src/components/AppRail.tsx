import type { ReactElement } from 'react'
import { useAppStore } from '../store/app-store'
import { Icon } from './Icon'

/**
 * 最左侧的窄导航栏：主视图入口。
 * 顶部留出 macOS 红绿灯的位置，所以整条 rail 都是拖拽区，按钮再单独关掉拖拽。
 */
export function AppRail(): ReactElement {
  const settingsOpen = useAppStore((state) => state.settingsOpen)
  const settingsTab = useAppStore((state) => state.settingsTab)
  const openSettings = useAppStore((state) => state.openSettings)
  const closeSettings = useAppStore((state) => state.closeSettings)
  const pluginsOpen = settingsOpen && (settingsTab === 'plugin-manage' || settingsTab === 'plugin-market')
  const hasWorkspace = useAppStore((state) => state.active !== null)
  const sidebarCollapsed = useAppStore((state) => state.sidebarCollapsed)
  const toggleSidebar = useAppStore((state) => state.toggleSidebar)

  return (
    <nav className="app-rail" aria-label="主导航">
      <div className="rail-drag" />
      <div className="rail-items">
        {hasWorkspace && sidebarCollapsed ? (
          <button className="rail-item" type="button" title="展开侧栏" onClick={toggleSidebar}>
            <Icon name="sidebar" size={17} />
          </button>
        ) : null}
        <button
          className={`rail-item ${!settingsOpen ? 'is-active' : ''}`}
          type="button"
          title="会话"
          onClick={() => closeSettings()}
        >
          <Icon name="home" size={17} />
        </button>
        <button
          className={`rail-item ${pluginsOpen ? 'is-active' : ''}`}
          type="button"
          title="插件"
          onClick={() => openSettings('plugin-manage')}
        >
          <Icon name="box" size={17} />
        </button>
      </div>
      <div className="rail-items rail-bottom">
        <button
          className={`rail-item ${settingsOpen && !pluginsOpen ? 'is-active' : ''}`}
          type="button"
          title="设置"
          onClick={() => openSettings('general')}
        >
          <Icon name="gear" size={17} />
        </button>
      </div>
    </nav>
  )
}
