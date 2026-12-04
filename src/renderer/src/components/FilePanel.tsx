import { useEffect, useRef, useState, type ReactElement } from 'react'
import { useAppStore, DEFAULT_FILE_PANEL_WIDTH } from '../store/app-store'
import { translate } from '../lib/i18n'
import { FileViewer } from './FileViewer'
import { Icon } from './Icon'

interface TreeMenu {
  x: number
  y: number
  path: string
  name: string
  /** 目录只能引用，不能在文件面板里「打开」 */
  dir: boolean
}

export function FilePanel(): ReactElement | null {
  const open = useAppStore((state) => state.filePanelOpen)
  const openFiles = useAppStore((state) => state.openFiles)
  const activeFile = useAppStore((state) => state.activeFile)
  const previews = useAppStore((state) => state.filePreviews)
  const previewLoading = useAppStore((state) => state.filePreviewLoading)
  const fileDrafts = useAppStore((state) => state.fileDrafts)
  const fileEditing = useAppStore((state) => state.fileEditing)
  const fileSaving = useAppStore((state) => state.fileSaving)
  const fileSaveErrors = useAppStore((state) => state.fileSaveErrors)
  const treeEntries = useAppStore((state) => state.treeEntries)
  const treeLoading = useAppStore((state) => state.treeLoading)
  const workspace = useAppStore((state) => state.active)
  const openFilePanel = useAppStore((state) => state.openFilePanel)
  const activateFile = useAppStore((state) => state.activateFile)
  const closeFile = useAppStore((state) => state.closeFile)
  const reloadFile = useAppStore((state) => state.reloadFile)
  const startFileEdit = useAppStore((state) => state.startFileEdit)
  const setFileDraft = useAppStore((state) => state.setFileDraft)
  const cancelFileEdit = useAppStore((state) => state.cancelFileEdit)
  const saveFile = useAppStore((state) => state.saveFile)
  const showTree = useAppStore((state) => state.showTree)
  const close = useAppStore((state) => state.closeFilePanel)
  const loadTree = useAppStore((state) => state.loadTree)
  const refreshTree = useAppStore((state) => state.refreshTree)
  const referenceFiles = useAppStore((state) => state.referenceFiles)
  const quoteText = useAppStore((state) => state.quoteText)
  const width = useAppStore((state) => state.filePanelWidth)
  const setFilePanelWidth = useAppStore((state) => state.setFilePanelWidth)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [menu, setMenu] = useState<TreeMenu | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  /** 全屏查看：文件面板铺满整个窗口 */
  const [fullscreen, setFullscreen] = useState(false)
  const [selection, setSelection] = useState<{ x: number; y: number; bottom: number; text: string } | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  /** 拖拽调整宽度中 */
  const [resizing, setResizing] = useState(false)

  // 拖拽调宽：从面板左边缘往左拖是变宽，所以用窗口右边界减鼠标位置
  useEffect(() => {
    if (!resizing) return
    const onMove = (event: MouseEvent): void => {
      setFilePanelWidth(window.innerWidth - event.clientX)
    }
    const onUp = (event: MouseEvent): void => {
      setResizing(false)
      setFilePanelWidth(window.innerWidth - event.clientX, true)
    }
    // 拖动时禁止选中文本，否则会选到面板里的内容
    const prevCursor = document.body.style.cursor
    const prevSelect = document.body.style.userSelect
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
    return () => {
      document.body.style.cursor = prevCursor
      document.body.style.userSelect = prevSelect
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
  }, [resizing, setFilePanelWidth])

  // 全屏时 Esc 退出；面板关闭时也复位，避免下次打开还是全屏
  useEffect(() => {
    if (!fullscreen) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setFullscreen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [fullscreen])

  useEffect(() => {
    if (!open) setFullscreen(false)
  }, [open])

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

  useEffect(() => {
    if (!open || !activeFile || !fileEditing[activeFile]) return
    const onKey = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        saveFile(activeFile)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, activeFile, fileEditing, saveFile])

  if (!open) return null

  const preview = activeFile ? previews[activeFile] : undefined
  const loading = activeFile ? !!previewLoading[activeFile] : false
  const isDirty = (path: string): boolean =>
    fileDrafts[path] !== undefined && fileDrafts[path] !== previews[path]?.content
  const requestCloseFile = (path: string): void => {
    if (isDirty(path) && !window.confirm(translate('放弃未保存的修改？'))) return
    closeFile(path)
  }
  const requestClosePanel = (): void => {
    const hasUnsaved = openFiles.some(isDirty)
    if (hasUnsaved && !window.confirm(translate('放弃未保存的修改？'))) return
    close()
  }
  const absolutePath = (path: string): string => {
    if (!workspace || !path) return ''
    if (path.startsWith('/')) return path
    return `${workspace.replace(/\/$/, '')}/${path}`
  }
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
  const onSelectText = (event: React.MouseEvent<HTMLElement>): void => {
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
              setMenu({ x: event.clientX, y: event.clientY, path: entry.path, name: entry.name, dir: isDir })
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
          {/* 文件和目录都可以引用到对话 */}
          <button
            className="tree-ref"
            type="button"
            title="用编辑器打开"
            onClick={(event) => {
              event.stopPropagation()
              void window.pi.openPath(absolutePath(entry.path))
            }}
          >
            <Icon name="external" size={11} />
          </button>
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
    <aside
      className={`file-panel ${fullscreen ? 'is-fullscreen' : ''} ${resizing ? 'is-resizing' : ''}`}
      style={fullscreen ? undefined : { width: `${width}px` }}
    >
      {/* 拖拽把手：贴左边缘，全屏时不需要 */}
      {fullscreen ? null : (
        <div
          className="file-panel-resizer"
          role="separator"
          aria-orientation="vertical"
          title="拖动调整宽度"
          onMouseDown={(event) => {
            event.preventDefault()
            setResizing(true)
          }}
          onDoubleClick={() => setFilePanelWidth(DEFAULT_FILE_PANEL_WIDTH, true)}
        />
      )}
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
            <div
              key={path}
              className={`file-tab ${activeFile === path ? 'is-active' : ''}`}
              title={isDirty(path) ? `${path} · 未保存` : path}
            >
              <button className="file-tab-label" type="button" onClick={() => activateFile(path)}>
                {path.split('/').pop()}
              </button>
              {isDirty(path) ? <span className="file-tab-dirty" title="未保存" /> : null}
              <button
                className="file-tab-close"
                type="button"
                title="关闭"
                onClick={(event) => {
                  event.stopPropagation()
                  requestCloseFile(path)
                }}
              >
                <Icon name="x" size={10} />
              </button>
            </div>
          ))}
        </div>
        <div className="file-panel-actions">
          {/* 当前文件交给设置里的默认编辑器 */}
          {activeFile ? (
            <button
              className="icon-button"
              type="button"
              title="用编辑器打开"
              onClick={() => void window.pi.openPath(absolutePath(activeFile))}
            >
              <Icon name="external" size={14} />
            </button>
          ) : null}
          <button
            className="icon-button"
            type="button"
            title="刷新"
            onClick={() => (activeFile ? reloadFile(activeFile) : refreshTree())}
          >
            <Icon name="refresh" size={14} />
          </button>
          {/* 全屏只对文件有意义：目录树本身就是列表，没有全屏的必要 */}
          {activeFile ? (
            <button
              className={`icon-button ${fullscreen ? 'is-active' : ''}`}
              type="button"
              title={fullscreen ? '退出全屏' : '全屏查看'}
              onClick={() => setFullscreen(!fullscreen)}
            >
              <Icon name={fullscreen ? 'collapse' : 'expand'} size={14} />
            </button>
          ) : null}
          <button className="icon-button" type="button" title="关闭" onClick={requestClosePanel}>
            <Icon name="x" size={14} />
          </button>
        </div>
      </header>

      {activeFile ? (
        <div className={`file-panel-body ${fileEditing[activeFile] ? 'is-editor' : ''}`}>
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
            <FileViewer
              preview={preview}
              path={activeFile}
              editing={!!fileEditing[activeFile]}
              draft={fileDrafts[activeFile]}
              saving={!!fileSaving[activeFile]}
              saveError={fileSaveErrors[activeFile] ?? null}
              onStartEdit={() => startFileEdit(activeFile)}
              onDraftChange={(content) => setFileDraft(activeFile, content)}
              onCancelEdit={() => cancelFileEdit(activeFile)}
              onSave={() => saveFile(activeFile)}
              onSelectText={onSelectText}
            />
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
          {menu.dir ? null : (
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
          )}
          {menu.dir ? null : (
            <button
              type="button"
              onClick={() => {
                void window.pi.openPath(absolutePath(menu.path))
                setMenu(null)
              }}
            >
              <Icon name="external" size={12} />
              用编辑器打开
            </button>
          )}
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
