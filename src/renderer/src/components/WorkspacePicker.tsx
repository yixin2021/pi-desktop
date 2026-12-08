import { useEffect, useRef, useState, type ReactElement } from 'react'
import { Icon } from './Icon'
import { browseDirectories, type DirectoryListing } from '../lib/workspace-browse'
import {
  getWorkspacePickRequest,
  resolveWorkspacePick,
  subscribeWorkspacePick
} from '../lib/workspace-picker'

/** 把路径拆成可点击的面包屑，根目录保留 `/` */
function crumbsOf(path: string): { name: string; path: string }[] {
  const parts = path.split('/').filter(Boolean)
  if (parts.length === 0) return [{ name: '/', path: '/' }]
  const items = [{ name: '/', path: '/' }]
  let acc = ''
  for (const part of parts) {
    acc += `/${part}`
    items.push({ name: part, path: acc })
  }
  return items
}

export function WorkspacePicker(): ReactElement | null {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'workspace' | 'directory'>('workspace')
  const [listing, setListing] = useState<DirectoryListing | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [manual, setManual] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const sync = (): void => {
      const request = getWorkspacePickRequest()
      setOpen(Boolean(request))
      if (request) {
        setMode(request.mode)
        setManual('')
        setError(null)
        setSelected(null)
        void load('')
      }
    }
    sync()
    return subscribeWorkspacePick(sync)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        resolveWorkspacePick(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  async function load(path: string): Promise<void> {
    setLoading(true)
    setError(null)
    try {
      const next = await browseDirectories(path)
      setListing(next)
      setSelected(next.path)
      setManual(next.path)
      if (listRef.current) listRef.current.scrollTop = 0
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '读取目录失败')
    } finally {
      setLoading(false)
    }
  }

  if (!open) return null

  const current = listing?.path ?? ''
  const crumbs = current ? crumbsOf(current) : []
  const title = mode === 'workspace' ? '打开项目' : '选择目录'

  const confirm = (): void => {
    const path = (manual.trim() || selected || current).trim()
    if (!path) return
    resolveWorkspacePick(path)
  }

  return (
    <div
      className="modal-overlay workspace-picker-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) resolveWorkspacePick(null)
      }}
    >
      <div className="modal workspace-picker" role="dialog" aria-label={title}>
        <header className="modal-head">
          <span className="modal-title">{title}</span>
          <button
            className="icon-button"
            type="button"
            title="关闭"
            onClick={() => resolveWorkspacePick(null)}
          >
            <Icon name="x" size={15} />
          </button>
        </header>

        <div className="workspace-picker-toolbar">
          <button
            className="icon-button"
            type="button"
            title="上一级"
            disabled={!listing?.parent || loading}
            onClick={() => listing?.parent && void load(listing.parent)}
          >
            <Icon name="chevron-left" size={15} />
          </button>
          <button
            className="icon-button"
            type="button"
            title="刷新"
            disabled={loading}
            onClick={() => void load(current)}
          >
            <Icon name="refresh" size={15} />
          </button>
          <div className="workspace-picker-crumbs">
            {crumbs.map((crumb, index) => (
              <span className="workspace-picker-crumb" key={crumb.path}>
                {index > 1 ? <span className="workspace-picker-sep">/</span> : null}
                <button
                  type="button"
                  className={index === crumbs.length - 1 ? 'is-current' : ''}
                  onClick={() => void load(crumb.path)}
                >
                  {index === 0 ? '根目录' : crumb.name}
                </button>
              </span>
            ))}
          </div>
        </div>

        <div className="workspace-picker-body">
          <div className="workspace-picker-side">
            {(listing?.places ?? []).map((place) => (
              <button
                key={place.path}
                type="button"
                className={`workspace-picker-place ${place.path === current ? 'is-active' : ''}`}
                title={place.path}
                onClick={() => void load(place.path)}
              >
                <Icon name="folder" size={13} />
                <span>{place.name}</span>
              </button>
            ))}
          </div>

          <div className="workspace-picker-list" ref={listRef}>
            {error ? <p className="workspace-picker-empty">{error}</p> : null}
            {!error && loading && !listing ? (
              <p className="workspace-picker-empty">读取中…</p>
            ) : null}
            {!error && listing && listing.entries.length === 0 ? (
              <p className="workspace-picker-empty">这个目录下没有子目录</p>
            ) : null}
            {(listing?.entries ?? []).map((entry) => (
              <div
                key={entry.path}
                className={`workspace-picker-row ${entry.path === selected ? 'is-selected' : ''}`}
                onClick={() => {
                  setSelected(entry.path)
                  setManual(entry.path)
                }}
                onDoubleClick={() => void load(entry.path)}
              >
                <Icon name="folder" size={14} />
                <span className="workspace-picker-name" title={entry.path}>
                  {entry.name}
                </span>
                {entry.path === selected ? (
                  <span className="workspace-picker-check" aria-hidden="true">
                    <Icon name="check" size={13} />
                  </span>
                ) : null}
                <button
                  className="workspace-picker-enter"
                  type="button"
                  title="进入目录"
                  onClick={(event) => {
                    event.stopPropagation()
                    void load(entry.path)
                  }}
                >
                  <Icon name="chevron-right" size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <footer className="workspace-picker-foot">
          <input
            className="settings-input workspace-picker-input"
            placeholder="当前路径，也可以直接输入绝对路径"
            value={manual}
            onChange={(event) => setManual(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                confirm()
              }
            }}
          />
          <button className="settings-ghost" type="button" onClick={() => resolveWorkspacePick(null)}>
            取消
          </button>
          <button
            className="settings-button"
            type="button"
            disabled={!manual.trim()}
            onClick={confirm}
          >
            {mode === 'workspace' ? '打开' : '选择'}
          </button>
        </footer>
      </div>
    </div>
  )
}
