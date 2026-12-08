import { fork, type ChildProcess } from 'node:child_process'
import type { HostCommand, HostEvent } from '../shared/protocol'
import { getSettings } from './settings'

interface SupervisorOptions {
  /** agent-host 入口脚本的绝对路径，由宿主解析 */
  hostPath: string
  /** 传给 host 的设置文件路径 */
  settingsPath: () => string
  onEvent: (event: HostEvent) => void
  onLog: (line: string) => void
  onExit: (info: { code: number | null; restarted: boolean }) => void
}

/**
 * 管理 agent host 子进程：启动、消息桥、崩溃重启。
 * 重启后自动重放 init + 最近一次会话，UI 只会看到一条断线提示。
 */
export class AgentSupervisor {
  private child: ChildProcess | null = null
  private disposed = false
  private restarts = 0
  private initCwd: string | null = null
  private lastOpenFile: string | null = null
  private pending: HostCommand[] = []

  constructor(private options: SupervisorOptions) {}

  private hostPath(): string {
    return this.options.hostPath
  }

  start(cwd: string): void {
    this.initCwd = cwd
    this.spawn()
  }

  private spawn(): void {
    if (this.disposed) return
    const host = this.hostPath()
    this.options.onLog(`[supervisor] spawn ${host}`)

    const child = fork(host, [], {
      execPath: process.execPath,
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        PI_OFFLINE: '1',
        PI_HARNESS_SETTINGS: this.options.settingsPath(),
        // 保留旧变量名，避免已有扩展和自动化脚本失效
        PI_DESKTOP_SETTINGS: this.options.settingsPath()
      },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc']
    })
    this.child = child

    child.stdout?.on('data', (chunk: Buffer) => this.options.onLog(`[host:out] ${chunk.toString().trimEnd()}`))
    child.stderr?.on('data', (chunk: Buffer) => this.options.onLog(`[host:err] ${chunk.toString().trimEnd()}`))

    child.on('message', (message) => {
      if (!message || typeof message !== 'object') return
      const event = message as HostEvent
      if (event.type === 'ready') this.restarts = 0
      this.options.onEvent(event)
    })

    child.on('error', (error) => {
      this.options.onLog(`[supervisor] child error ${String(error)}`)
    })

    child.on('exit', (code) => {
      this.child = null
      if (this.disposed) return
      const canRestart = this.restarts < 3
      this.options.onExit({ code, restarted: canRestart })
      if (!canRestart) {
        this.options.onEvent({
          type: 'error',
          message:
            getSettings().locale === 'en'
              ? 'The agent host exited repeatedly and auto-restart has stopped. Check the logs or restart the app.'
              : 'agent host 连续退出，已停止自动重启。请检查日志或重启应用。'
        })
        return
      }
      this.restarts += 1
      setTimeout(() => {
        if (this.disposed) return
        this.spawn()
        if (this.initCwd) this.deliver({ type: 'init', cwd: this.initCwd })
        if (this.lastOpenFile) this.deliver({ type: 'open-session', file: this.lastOpenFile })
      }, 400 * this.restarts)
    })

    // 首次启动的 init 由渲染层发送（进入工作区时）；这里只冲刷排队命令。
    // 崩溃重启后由 exit 回调重放 init + 上次会话。
    for (const command of this.pending.splice(0)) this.deliver(command)  }

  private deliver(command: HostCommand): void {
    if (this.child?.connected) this.child.send(command)
    else this.pending.push(command)
  }

  send(command: HostCommand): void {
    if (command.type === 'open-session') this.lastOpenFile = command.file
    if (command.type === 'new-session') this.lastOpenFile = null
    if (command.type === 'init') this.initCwd = command.cwd
    if (!this.child && !this.disposed) {
      if (command.type === 'init') {
        this.spawn()
        return
      }
      this.pending.push(command)
      return
    }
    this.deliver(command)
  }

  dispose(): void {
    this.disposed = true
    try {
      if (this.child?.connected) this.child.send({ type: 'shutdown' } satisfies HostCommand)
    } catch {
      // ignore
    }
    setTimeout(() => {
      this.child?.kill()
      this.child = null
    }, 150)
  }
}
