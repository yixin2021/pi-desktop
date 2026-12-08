import { existsSync, statSync } from 'node:fs'
import type { HostCommand, HostEvent } from '../shared/protocol'
import { AgentSupervisor } from './agent-supervisor'

/**
 * 每个工作区一个 agent host 进程。
 * 切换工作区不影响其他工作区继续执行；事件按 workspace 打标后转发给渲染层。
 */
export class WorkspaceManager {
  private supervisors = new Map<string, AgentSupervisor>()

  constructor(
    private options: {
      hostPath: string
      settingsPath: () => string
      onEvent: (workspace: string, event: HostEvent) => void
      onLog: (line: string) => void
      onExit: (workspace: string, info: { code: number | null; restarted: boolean }) => void
    }
  ) {}

  getOrCreate(workspace: string): AgentSupervisor {
    const existing = this.supervisors.get(workspace)
    if (existing) return existing

    const supervisor = new AgentSupervisor({
      hostPath: this.options.hostPath,
      settingsPath: this.options.settingsPath,
      onEvent: (event) => this.options.onEvent(workspace, event),
      onLog: this.options.onLog,
      onExit: (info) => this.options.onExit(workspace, info)
    })
    this.supervisors.set(workspace, supervisor)
    supervisor.start(workspace)
    return supervisor
  }

  send(workspace: string, command: HostCommand): void {
    this.getOrCreate(workspace).send(command)
  }

  runningWorkspaces(): string[] {
    return [...this.supervisors.keys()]
  }

  disposeWorkspace(workspace: string): void {
    const supervisor = this.supervisors.get(workspace)
    if (!supervisor) return
    supervisor.dispose()
    this.supervisors.delete(workspace)
  }

  disposeAll(): void {
    for (const supervisor of this.supervisors.values()) supervisor.dispose()
    this.supervisors.clear()
  }
}

export function isExistingWorkspace(path: string): boolean {
  try {
    return existsSync(path) && statSync(path).isDirectory()
  } catch {
    return false
  }
}
