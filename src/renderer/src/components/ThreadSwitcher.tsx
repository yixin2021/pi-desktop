import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { currentWorkspaceSlice, useAppStore, sessionKey, workspaceName } from '../store/app-store'
import {
  loadThreadSwitcherOrder,
  orderThreadSwitcherEntries,
  type ThreadSwitcherEntry
} from '../lib/thread-switcher-order'

const OVERLAY_DELAY_MS = 150

interface SwitcherState {
  entries: ThreadSwitcherEntry[]
  index: number
  overlayVisible: boolean
}

function collectEntries(): { entries: ThreadSwitcherEntry[]; currentKey: string | null } {
  const state = useAppStore.getState()
  const workspaces = new Set([...state.recentWorkspaces, ...(state.active ? [state.active] : [])])
  if (state.scratchWorkspace) workspaces.add(state.scratchWorkspace)
  const seen = new Set<string>()
  const entries: ThreadSwitcherEntry[] = []
  for (const item of state.allSessions) {
    if (!item.file || item.draft) continue
    if (!workspaces.has(item.cwd)) continue
    const key = sessionKey(item.cwd, item.file)
    if (seen.has(key)) continue
    seen.add(key)
    entries.push({
      key,
      workspace: item.cwd,
      file: item.file,
      title: item.name || item.firstMessage || '未命名会话',
      contextLabel: workspaceName(item.cwd)
    })
  }
  entries.sort((left, right) => {
    const a = state.allSessions.find((item) => item.file === left.file)?.modified ?? 0
    const b = state.allSessions.find((item) => item.file === right.file)?.modified ?? 0
    return b - a
  })
  const ordered = orderThreadSwitcherEntries(entries, loadThreadSwitcherOrder())
  const currentFile = state.active ? currentWorkspaceSlice(state)?.session?.file ?? null : null
  return {
    entries: [...ordered],
    currentKey: state.active && currentFile ? sessionKey(state.active, currentFile) : null
  }
}

export function ThreadSwitcher(): ReactElement | null {
  const [state, setState] = useState<SwitcherState | null>(null)
  const stateRef = useRef<SwitcherState | null>(null)
  const overlayTimerRef = useRef<number | undefined>(undefined)
  const listRef = useRef<HTMLUListElement | null>(null)

  const update = useCallback((next: SwitcherState | null): void => {
    stateRef.current = next
    setState(next)
    if (!next || next.overlayVisible) {
      window.clearTimeout(overlayTimerRef.current)
      overlayTimerRef.current = undefined
    }
  }, [])

  const choose = useCallback(
    (index: number): void => {
      const entry = stateRef.current?.entries[index]
      update(null)
      if (!entry) return
      const app = useAppStore.getState()
      // 当前会话要按当前通道找：切片键不再等于工作区路径
      const current = app.active ? currentWorkspaceSlice(app)?.session?.file ?? null : null
      if (app.active === entry.workspace && current === entry.file) return
      void app.openSessionAndRead(entry.workspace, entry.file)
    },
    [update]
  )

  const cancel = useCallback((): void => update(null), [update])

  useEffect(() => {
    const step = (current: SwitcherState, delta: number): void => {
      const count = current.entries.length
      if (count === 0) return
      update({
        ...current,
        index: (current.index + delta + count) % count,
        overlayVisible: true
      })
    }

    const open = (backward: boolean): boolean => {
      const { entries, currentKey } = collectEntries()
      if (entries.length < 2) return false
      const firstIsCurrent = Boolean(currentKey && entries[0]?.key === currentKey)
      const index = backward ? entries.length - 1 : firstIsCurrent ? 1 : 0
      update({ entries, index, overlayVisible: false })
      overlayTimerRef.current = window.setTimeout(() => {
        const current = stateRef.current
        if (current && !current.overlayVisible) update({ ...current, overlayVisible: true })
      }, OVERLAY_DELAY_MS)
      return true
    }

    const swallow = (event: KeyboardEvent): void => {
      event.preventDefault()
      event.stopPropagation()
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.isComposing) return
      const current = stateRef.current
      const isChord = event.key === 'Tab' && event.ctrlKey && !event.metaKey && !event.altKey
      if (isChord) {
        if (current) {
          swallow(event)
          step(current, event.shiftKey ? -1 : 1)
          return
        }
        if (document.querySelector("[aria-modal='true']")) return
        if (event.target instanceof Element && event.target.closest('.session-rename')) return
        if (open(event.shiftKey)) swallow(event)
        return
      }
      if (!current) return
      if (event.key === 'Control' || event.key === 'Shift') return
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        swallow(event)
        step(current, event.key === 'ArrowDown' ? 1 : -1)
        return
      }
      if (event.key === 'Enter') {
        swallow(event)
        choose(current.index)
        return
      }
      if (event.key === 'Escape') {
        swallow(event)
        cancel()
      }
    }

    const handleKeyUp = (event: KeyboardEvent): void => {
      const current = stateRef.current
      if (current && (event.key === 'Control' || !event.ctrlKey)) choose(current.index)
    }

    const handlePointerDown = (event: PointerEvent): void => {
      if (stateRef.current && !event.ctrlKey) cancel()
    }

    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('keyup', handleKeyUp, true)
    window.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('keyup', handleKeyUp, true)
      window.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('blur', cancel)
      window.clearTimeout(overlayTimerRef.current)
    }
  }, [cancel, choose, update])

  useEffect(() => {
    if (!state?.overlayVisible) return
    listRef.current
      ?.querySelector<HTMLElement>("[aria-selected='true']")
      ?.scrollIntoView({ block: 'nearest' })
  }, [state?.index, state?.overlayVisible])

  if (!state?.overlayVisible) return null

  return (
    <div className="thread-switcher" role="presentation">
      <div className="thread-switcher-panel">
        <div className="thread-switcher-title">切换会话</div>
        <ul aria-label="最近会话" className="thread-switcher-list" role="listbox" ref={listRef}>
          {state.entries.map((entry, index) => (
            <li
              key={entry.key}
              role="option"
              aria-selected={index === state.index}
              className={`thread-switcher-item ${index === state.index ? 'is-selected' : ''}`}
              onMouseDown={(event) => {
                event.preventDefault()
                choose(index)
              }}
            >
              <span className="thread-switcher-item-title">{entry.title}</span>
              <span className="thread-switcher-item-context">{entry.contextLabel}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
