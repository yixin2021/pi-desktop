import { useCallback, useEffect, useReducer, useRef, type ReactElement } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { useAppStore } from '../store/app-store'
import { terminalFontFamily, terminalTheme } from '../lib/terminal-theme'

export interface TerminalTabInfo {
  id: string
  workspace: string
  label: string
}

interface Session {
  id: string
  workspace: string
  label: string
  terminal: Terminal
  fit: FitAddon
  host: HTMLDivElement
  pending: string[]
}

interface TerminalPanelProps {
  /** 终端固定运行的工作区；不传则跟随当前项目 */
  workspace?: string
  visible?: boolean
  showTabs?: boolean
}

let sessionCounter = 0

export function TerminalPanel({ workspace, visible = true, showTabs = true }: TerminalPanelProps): ReactElement {
  const current = useAppStore((state) => state.active)
  const locale = useAppStore((state) => state.locale)
  const theme = useAppStore((state) => state.theme)
  const codeFontFamily = useAppStore((state) => state.codeFontFamily)
  const codeFontSize = useAppStore((state) => state.codeFontSize)
  const active = workspace ?? current
  const containerRef = useRef<HTMLDivElement | null>(null)
  const sessionsRef = useRef<Map<string, Session>>(new Map())
  const tabsRef = useRef<TerminalTabInfo[]>([])
  const activeRef = useRef<string | null>(null)
  const orphanDataRef = useRef<string[]>([])
  const [, bump] = useReducer((value: number) => value + 1, 0)

  const activate = useCallback((id: string): void => {
    activeRef.current = id
    for (const [tabId, session] of sessionsRef.current) {
      session.host.style.display = tabId === id ? '' : 'none'
      if (tabId === id) {
        requestAnimationFrame(() => {
          session.fit.fit()
          session.terminal.focus()
        })
      }
    }
    bump()
  }, [])

  const createSession = useCallback(
    (workspace: string, forceNew = false): void => {
      const container = containerRef.current
      if (!container) return
      const existing = tabsRef.current.find((tab) => tab.workspace === workspace)
      if (existing && !forceNew) {
        activate(existing.id)
        return
      }
      sessionCounter += 1
      const id = `terminal-${Date.now()}-${sessionCounter}`
      const host = document.createElement('div')
      host.className = 'terminal-session'
      container.appendChild(host)
      const terminal = new Terminal({
        convertEol: true,
        cursorBlink: true,
        fontFamily: terminalFontFamily(),
        fontSize: codeFontSize,
        theme: terminalTheme()
      })
      const fit = new FitAddon()
      terminal.loadAddon(fit)
      terminal.open(host)
      const label = `终端 ${sessionCounter}`
      const session: Session = { id: '', workspace, label, terminal, fit, host, pending: [] }
      sessionsRef.current.set(id, session)
      tabsRef.current.push({ id, workspace, label })
      terminal.onData((data) => {
        if (session.id) void window.pi.terminalWrite(session.id, data)
        else session.pending.push(data)
      })
      const size = fit.proposeDimensions()
      void window.pi
        .terminalStart({ workspace, cols: size?.cols ?? 80, rows: size?.rows ?? 24 })
        .then((ptyId) => {
          session.id = ptyId
          for (const data of session.pending.splice(0)) terminal.write(data)
          for (const data of orphanDataRef.current.splice(0)) terminal.write(data)
          fit.fit()
          terminal.focus()
          bump()
        })
        .catch((error: unknown) =>
          terminal.writeln(
            locale === 'en' ? `Failed to start: ${String(error)}` : `启动失败：${String(error)}`
          )
        )
      activate(id)
    },
    [activate, codeFontSize, locale]
  )

  const closeSession = useCallback(
    (id: string): void => {
      const session = sessionsRef.current.get(id)
      if (!session) return
      if (session.id) window.pi.terminalStop(session.id)
      session.terminal.dispose()
      session.host.remove()
      sessionsRef.current.delete(id)
      tabsRef.current = tabsRef.current.filter((tab) => tab.id !== id)
      const next = tabsRef.current.find((tab) => tab.workspace === session.workspace)
      if (next) activate(next.id)
      else if (session.workspace === active) createSession(session.workspace)
      else activeRef.current = null
      bump()
    },
    [activate, active, createSession]
  )

  useEffect(() => {
    if (!active || !containerRef.current) return
    const workspaceTabs = tabsRef.current.filter((tab) => tab.workspace === active)
    if (workspaceTabs.length === 0) createSession(active)
    else activate(workspaceTabs[0].id)
  }, [active, activate, createSession])

  useEffect(() => {
    if (!visible) return
    const id = activeRef.current
    const session = id ? sessionsRef.current.get(id) : null
    if (!session) return
    requestAnimationFrame(() => {
      session.fit.fit()
      session.terminal.focus()
    })
  }, [visible])

  useEffect(() => {
    const fontFamily = terminalFontFamily()
    const nextTheme = terminalTheme()
    for (const session of sessionsRef.current.values()) {
      session.terminal.options.theme = nextTheme
      session.terminal.options.fontFamily = fontFamily
      session.terminal.options.fontSize = codeFontSize
      session.fit.fit()
    }
  }, [theme, codeFontFamily, codeFontSize])

  useEffect(() => {
    const offData = window.pi.onTerminalData(({ id, data }) => {
      const session = [...sessionsRef.current.values()].find((item) => item.id === id)
      if (session) session.terminal.write(data)
      else orphanDataRef.current.push(data)
    })
    const offExit = window.pi.onTerminalExit(({ id, code }) => {
      const session = [...sessionsRef.current.values()].find((item) => item.id === id)
      if (!session) return
      session.terminal.writeln(
        locale === 'en' ? `\r\n[Process exited with code ${code}]` : `\r\n[进程退出，代码 ${code}]`
      )
      session.id = ''
    })
    const observer = new ResizeObserver(() => {
      const id = activeRef.current
      if (!id) return
      const session = sessionsRef.current.get(id)
      if (!session?.id) return
      session.fit.fit()
      const size = session.fit.proposeDimensions()
      if (size) window.pi.terminalResize(session.id, size.cols, size.rows)
    })
    if (containerRef.current) observer.observe(containerRef.current)
    return () => {
      offData()
      offExit()
      observer.disconnect()
    }
  }, [locale])

  useEffect(
    () => () => {
      for (const session of sessionsRef.current.values()) {
        if (session.id) window.pi.terminalStop(session.id)
        session.terminal.dispose()
        session.host.remove()
      }
      sessionsRef.current.clear()
      tabsRef.current = []
      activeRef.current = null
    },
    []
  )

  const tabs = tabsRef.current.filter((tab) => tab.workspace === active)
  const activeId = activeRef.current

  return (
    <div className="terminal-view">
      {showTabs ? (
        <div className="terminal-tabs">
          {tabs.map((tab) => (
            <div
              key={tab.id}
              className={`terminal-tab ${activeId === tab.id ? 'is-active' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => activate(tab.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') activate(tab.id)
              }}
            >
              <span>{tab.label}</span>
              <button
                type="button"
                title="关闭终端标签"
                onClick={(event) => {
                  event.stopPropagation()
                  closeSession(tab.id)
                }}
              >
                ×
              </button>
            </div>
          ))}
          <button
            className="terminal-add"
            type="button"
            title="新建终端标签"
            onClick={() => {
              if (active) createSession(active, true)
            }}
          >
            +
          </button>
          <span className="terminal-tabs-spacer" />
        </div>
      ) : null}
      <div className="terminal-view-body" ref={containerRef} />
    </div>
  )
}
