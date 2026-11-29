import { useEffect, useState, type ReactElement } from 'react'
import { useAppStore } from '../store/app-store'
import { Icon } from './Icon'

function formatSize(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 102.4) / 10} KB`
  return `${Math.round(size / 104857.6) / 10} MB`
}

export function FilePanel(): ReactElement | null {
  const open = useAppStore((state) => state.filePanelOpen)
  const openFiles = useAppStore((state) => state.openFiles)
  const activeFile = useAppStore((state) => state.activeFile)
  const previews = useAppStore((state) => state.filePreviews)
  const previewLoading = useAppStore((state) => state.filePreviewLoading)
  const treeEntries = useAppStore((state) => state.treeEntries)
  const treeLoading = useAppStore((state) => state.treeLoading)
  const workspace = useAppStore((state) => state.active)
  const openFilePanel = useAppStore((state) => state.openFilePanel)
  const activateFile = useAppStore((state) => state.activateFile)
  const closeFile = useAppStore((state) => state.closeFile)
  const reloadFile = useAppStore((state) => state.reloadFile)
  const showTree = useAppStore((state) => state.showTree)
  const close = useAppStore((state) => state.closeFilePanel)
  const loadTree = useAppStore((state) => state.loadTree)
  const refreshTree = useAppStore((state) => state.refreshTree)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!open || activeFile !== null) return
    if (treeEntries[''] === undefined && !treeLoading['']) loadTree('')
  }, [open, activeFile, treeEntries, treeLoading, loadTree])

  if (!open) return null

  const preview = activeFile ? previews[activeFile] : undefined
  const loading = activeFile ? !!previewLoading[activeFile] : false
  const fileName = activeFile?.split('/').pop() || '文件'
  const absolutePath =
    preview && workspace
      ? preview.path.startsWith('/')
        ? preview.path
        : `${workspace.replace(/\/$/, '')}/${preview.path}`
      : ''

  const toggleDir = (path: string): void => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
    if (treeEntries[path] === undefined && !treeLoading[path]) loadTree(path)
  }

  const renderEntries = (path: string, depth: number): ReactElement[] => {
    const rows: ReactElement[] = []
    for (const entry of treeEntries[path] ?? []) {
      const isDir = entry.type === 'dir'
      const isOpen = expanded.has(entry.path)
      rows.push(
        <button
          key={entry.path}
          className={`tree-row ${isDir ? 'is-dir' : ''}`}
          type="button"
          style={{ paddingLeft: 6 + depth * 14 }}
          title={entry.path}
          onClick={() => (isDir ? toggleDir(entry.path) : openFilePanel(entry.path))}
        >
          {isDir ? (
            <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={11} />
          ) : (
            <span className="tree-spacer" />
          )}
          <Icon name={isDir ? 'folder' : 'file'} size={13} />
          <span className="tree-name">{entry.name}</span>
        </button>
      )
      if (isDir && isOpen) {
        if (treeLoading[entry.path]) {
          rows.push(
            <div
              key={`${entry.path}:loading`}
              className="tree-loading"
              style={{ paddingLeft: 24 + depth * 14 }}
            >
              读取中…
            </div>
          )
        } else {
          rows.push(...renderEntries(entry.path, depth + 1))
        }
      }
    }
    return rows
  }

  return (
    <aside className="file-panel">
      <header className="file-panel-head">
        <div className="file-panel-tabs">
          <button
            className={`file-tab ${activeFile === null ? 'is-active' : ''}`}
            type="button"
            onClick={showTree}
          >
            文件
          </button>
          {openFiles.map((path) => (
            <div key={path} className={`file-tab ${activeFile === path ? 'is-active' : ''}`} title={path}>
              <button className="file-tab-label" type="button" onClick={() => activateFile(path)}>
                {path.split('/').pop()}
              </button>
              <button
                className="file-tab-close"
                type="button"
                title="关闭"
                onClick={(event) => {
                  event.stopPropagation()
                  closeFile(path)
                }}
              >
                <Icon name="x" size={10} />
              </button>
            </div>
          ))}
        </div>
        <div className="file-panel-actions">
          <button
            className="icon-button"
            type="button"
            title="刷新"
            onClick={() => (activeFile ? reloadFile(activeFile) : refreshTree())}
          >
            <Icon name="refresh" size={14} />
          </button>
          <button
            className="icon-button"
            type="button"
            title="在默认应用打开"
            disabled={!preview}
            onClick={() => {
              if (absolutePath) void window.pi.openPath(absolutePath)
            }}
          >
            <Icon name="external" size={14} />
          </button>
          <button className="icon-button" type="button" title="关闭" onClick={close}>
            <Icon name="x" size={14} />
          </button>
        </div>
      </header>

      {activeFile ? (
        <div className="file-panel-body">
          {loading ? (
            <div className="file-panel-empty">
              <span className="spinner" />
              读取中…
            </div>
          ) : !preview ? (
            <div className="file-panel-empty">点击对话中的文件查看内容</div>
          ) : preview.error ? (
            <div className="file-panel-empty is-error">{preview.error}</div>
          ) : (
            <>
              <div className="file-panel-meta">
                <span className="file-panel-name">{fileName}</span>
                <span className="file-panel-path mono">{preview.path}</span>
                <span className="file-panel-size">{formatSize(preview.size)}</span>
              </div>
              {preview.binary ? (
                <div className="file-panel-empty">二进制文件，无法预览</div>
              ) : (
                <>
                  <pre className="file-panel-code">{preview.content}</pre>
                  {preview.truncated ? <div className="file-panel-note">已截断，仅显示前 256 KB</div> : null}
                </>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="file-panel-body">
          {treeLoading[''] && (treeEntries[''] ?? []).length === 0 ? (
            <div className="file-panel-empty">
              <span className="spinner" />
              读取中…
            </div>
          ) : treeEntries[''] !== undefined && treeEntries[''].length === 0 ? (
            <div className="file-panel-empty">目录为空</div>
          ) : (
            <div className="tree-list">{renderEntries('', 0)}</div>
          )}
        </div>
      )}
    </aside>
  )
}
