import { useEffect, useRef, useState, type ReactElement } from 'react'
import { useAppStore } from '../store/app-store'
import { Icon } from './Icon'

function formatSize(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 102.4) / 10} KB`
  return `${Math.round(size / 104857.6) / 10} MB`
}

interface TreeMenu {
  x: number
  y: number
  path: string
  name: string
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
  const referenceFiles = useAppStore((state) => state.referenceFiles)
  const quoteText = useAppStore((state) => state.quoteText)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [menu, setMenu] = useState<TreeMenu | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [selection, setSelection] = useState<{ x: number; y: number; bottom: number; text: string } | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  /** 记住最后打开的文件：切到「文件」树后跳转按钮仍然可用 */
  const [lastFile, setLastFile] = useState<string | null>(null)

  useEffect(() => {
    if (activeFile) setLastFile(activeFile)
  }, [activeFile])

  useEffect(() => {
    if (!menu) return
    const close = (event: Event): void => {
      if (menuRef.current?.contains(event.target as Node)) return
      setMenu(null)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMenu(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [menu])

  useEffect(() => {
    if (!open || activeFile !== null) return
    if (treeEntries[''] === undefined && !treeLoading['']) loadTree('')
  }, [open, activeFile, treeEntries, treeLoading, loadTree])

  if (!open) return null

  const preview = activeFile ? previews[activeFile] : undefined
  const loading = activeFile ? !!previewLoading[activeFile] : false
  const fileName = activeFile?.split('/').pop() || '文件'
  const absolutePath = (path: string): string => {
    if (!workspace || !path) return ''
    if (path.startsWith('/')) return path
    return `${workspace.replace(/\/$/, '')}/${path}`
  }
  // 当前标签对应的绝对路径：优先激活文件，其次最后打开的文件（树视图下）
  const targetFile = activeFile ?? lastFile
  const activeAbsolute = targetFile ? absolutePath(previews[targetFile]?.path ?? targetFile) : ''
  // 选区靠近面板顶部时把浮层放到下方，避免压住标签栏
  const selectionBelow = !!selection && selection.y < 120

  const toggleDir = (path: string): void => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
    if (treeEntries[path] === undefined && !treeLoading[path]) loadTree(path)
  }

  /** 在文件内容里框选文字后浮出「引用到对话」 */
  const onSelectText = (event: React.MouseEvent<HTMLPreElement>): void => {
    const selection = window.getSelection()
    const text = selection?.toString().trim()
    if (!selection || !text) {
      setSelection(null)
      return
    }
    const range = selection.getRangeAt(0)
    if (!event.currentTarget.contains(range.commonAncestorContainer)) {
      setSelection(null)
      return
    }
    const rect = range.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) {
      setSelection(null)
      return
    }
    setSelection({ x: rect.left + rect.width / 2, y: rect.top, bottom: rect.bottom, text })
  }

  const renderEntries = (path: string, depth: number): ReactElement[] => {
    const rows: ReactElement[] = []
    for (const entry of treeEntries[path] ?? []) {
      const isDir = entry.type === 'dir'
      const isOpen = expanded.has(entry.path)
      rows.push(
        <div
          key={entry.path}
          className={`tree-row-wrap ${hovered === entry.path ? 'is-hover' : ''}`}
          onMouseEnter={() => setHovered(entry.path)}
          onMouseLeave={() => setHovered((current) => (current === entry.path ? null : current))}
        >
          <button
            className={`tree-row ${isDir ? 'is-dir' : ''}`}
            type="button"
            style={{ paddingLeft: 6 + depth * 14 }}
            title={entry.path}
            onClick={() => (isDir ? toggleDir(entry.path) : openFilePanel(entry.path))}
            onContextMenu={(event) => {
              event.preventDefault()
              if (isDir) return
              setMenu({ x: event.clientX, y: event.clientY, path: entry.path, name: entry.name })
            }}
          >
            {isDir ? (
              <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} size={11} />
            ) : (
              <span className="tree-spacer" />
            )}
            <Icon name={isDir ? 'folder' : 'file'} size={13} />
            <span className="tree-name">{entry.name}</span>
          </button>
          {!isDir ? (
            <button
              className="tree-ref"
              type="button"
              title="引用到对话"
              onClick={(event) => {
                event.stopPropagation()
                referenceFiles([entry.path])
              }}
            >
              <Icon name="quote" size={11} />
            </button>
          ) : null}
        </div>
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
            title="引用到对话"
            disabled={!targetFile}
            onClick={() => {
              if (targetFile) referenceFiles([targetFile])
            }}
          >
            <Icon name="quote" size={14} />
          </button>
          <button
            className="icon-button"
            type="button"
            title="在默认应用打开"
            disabled={!activeAbsolute}
            onClick={() => {
              if (activeAbsolute) void window.pi.openPath(activeAbsolute)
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
                  <pre className="file-panel-code" onMouseUp={onSelectText}>
                    {preview.content}
                  </pre>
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
      {selection ? (
        <div
          className={`selection-quote panel-quote ${selectionBelow ? 'is-below' : ''}`}
          style={{
            left: Math.max(8, Math.min(selection.x, window.innerWidth - 150)),
            top: selectionBelow ? selection.bottom + 6 : selection.y - 6
          }}
        >
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              quoteText(selection.text)
              setSelection(null)
              window.getSelection()?.removeAllRanges()
            }}
          >
            <Icon name="quote" size={12} />
            引用到对话
          </button>
        </div>
      ) : null}
      {menu ? (
        <div
          className="session-menu"
          ref={menuRef}
          style={{ left: Math.min(menu.x, window.innerWidth - 200), top: menu.y }}
        >
          <button
            type="button"
            onClick={() => {
              referenceFiles([menu.path])
              setMenu(null)
            }}
          >
            <Icon name="quote" size={12} />
            引用到对话
          </button>
          <button
            type="button"
            onClick={() => {
              openFilePanel(menu.path)
              setMenu(null)
            }}
          >
            <Icon name="file" size={12} />
            在文件面板打开
          </button>
          <button
            type="button"
            onClick={() => {
              void window.pi.showInFolder(absolutePath(menu.path))
              setMenu(null)
            }}
          >
            <Icon name="folder" size={12} />
            在 Finder 中显示
          </button>
        </div>
      ) : null}
    </aside>
  )
}
