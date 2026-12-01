import { useEffect, useRef, useState, type ReactElement } from 'react'
import { useAppStore, useWorkspace } from '../store/app-store'
import { Icon } from './Icon'
import { ToolChecklist } from './ToolChecklist'

export function ToolsDialog(): ReactElement | null {
  const open = useAppStore((state) => state.toolsOpen)
  const close = useAppStore((state) => state.closeTools)
  const settings = useAppStore((state) => state.settings)
  const setActiveTools = useAppStore((state) => state.setActiveTools)
  const { activeTools, modeName } = useWorkspace()
  const [selected, setSelected] = useState<string[]>([])
  // 用户动过勾选后就不再被宿主的 tools 事件覆盖，避免刚勾完就被同步回去
  const dirty = useRef(false)

  const tools = settings?.tools ?? []

  useEffect(() => {
    if (!open) {
      dirty.current = false
      return
    }
    if (dirty.current || tools.length === 0) return
    const all = tools.map((tool) => tool.name)
    setSelected(activeTools.length > 0 ? activeTools.filter((name) => all.includes(name)) : all)
  }, [open, settings, activeTools, tools])

  const updateSelected = (next: string[]): void => {
    dirty.current = true
    setSelected(next)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  if (!open) return null

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="modal tools-modal" role="dialog" aria-label="工具管理">
        <header className="modal-head">
          <span className="modal-title">工具{modeName ? ` · ${modeName}` : ''}</span>
          <button className="icon-button" type="button" title="关闭" onClick={close}>
            <Icon name="x" size={15} />
          </button>
        </header>
        <p className="modal-sub">勾选本次对话可用的工具，立即对当前会话生效</p>

        <div className="tool-actions">
          <button
            className="settings-ghost"
            type="button"
            onClick={() => updateSelected(tools.map((tool) => tool.name))}
          >
            全选
          </button>
          <button className="settings-ghost" type="button" onClick={() => updateSelected([])}>
            清空
          </button>
          <span className="settings-toolbar-count">
            {selected.length} / {tools.length}
          </span>
        </div>

        <ToolChecklist tools={tools} selected={selected} onChange={updateSelected} />

        <footer className="modal-foot">
          <button className="settings-ghost" type="button" onClick={close}>
            取消
          </button>
          <button
            className="settings-button"
            type="button"
            disabled={selected.length === 0}
            onClick={() => {
              setActiveTools(selected)
              close()
            }}
          >
            应用
          </button>
        </footer>
      </div>
    </div>
  )
}
