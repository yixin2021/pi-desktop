import { existsSync, statSync } from 'node:fs'
import type { HostCommand, HostEvent } from '../shared/protocol'
import { AgentSupervisor } from './agent-supervisor'

/**
 * agent host 的寻址单位是「通道」而不是「工作区」。
 * 一个通道 = 一个 host 进程 = 一个会话；同一个工作区可以同时挂多条通道，
 * 于是「这个会话还在跑」不再挡住用户去看、去开另一个会话。
 * 事件按通道打标转发，渲染层据此把状态放回各自的 slice。
 */
export class WorkspaceManager {
  private supervisors = new Map<string, AgentSupervisor>()
  /** 通道 -> 工作区，用于校验、清理与「这个工作区还开着哪些通道」 */
  private owners = new Map<string, string>()

  constructor(
    private options: {
      hostPath: string
      settingsPath: () => string
      onEvent: (workspace: string, event: HostEvent, channel: string) => void
      onLog: (line: string) => void
      onExit: (workspace: string, info: { code: number | null; restarted: boolean }, channel: string) => void
    }
  ) {}

  /** 缺省通道就是工作区本身：单会话客户端与旧脚本不需要知道通道的存在 */
  private resolve(workspace: string, channel?: string): string {
    return channel && channel.trim() ? channel : workspace
  }

  getOrCreate(workspace: string, channel?: string): AgentSupervisor {
    const key = this.resolve(workspace, channel)
    const existing = this.supervisors.get(key)
    if (existing) return existing

    const supervisor = new AgentSupervisor({
      hostPath: this.options.hostPath,
      settingsPath: this.options.settingsPath,
      onEvent: (event) => this.options.onEvent(workspace, event, key),
      onLog: this.options.onLog,
      onExit: (info) => this.options.onExit(workspace, info, key)
    })
    this.supervisors.set(key, supervisor)
    this.owners.set(key, workspace)
    supervisor.start(workspace)
    return supervisor
  }

  send(workspace: string, command: HostCommand, channel?: string): void {
    this.getOrCreate(workspace, channel).send(command)
  }

  /** 工作区列表（去重）：侧栏与「还有哪些项目开着」仍按项目维度展示 */
  runningWorkspaces(): string[] {
    return [...new Set(this.owners.values())]
  }

  /** 某个工作区当前开着的通道 */
  channelsOf(workspace: string): string[] {
    return [...this.owners.entries()]
      .filter(([, owner]) => owner === workspace)
      .map(([channel]) => channel)
  }

  disposeChannel(channel: string): void {
    const supervisor = this.supervisors.get(channel)
    if (!supervisor) return
    supervisor.dispose()
    this.supervisors.delete(channel)
    this.owners.delete(channel)
  }

  disposeWorkspace(workspace: string): void {
    for (const channel of this.channelsOf(workspace)) this.disposeChannel(channel)
  }

  disposeAll(): void {
    for (const supervisor of this.supervisors.values()) supervisor.dispose()
    this.supervisors.clear()
    this.owners.clear()
  }
}

export function isExistingWorkspace(path: string): boolean {
  try {
    return existsSync(path) && statSync(path).isDirectory()
  } catch {
    return false
  }
}
