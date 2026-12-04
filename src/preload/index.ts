import { contextBridge, ipcRenderer } from 'electron'
import type {
  CommandEnvelope,
  DesktopSettings,
  GitRepoInfo,
  HostCommand,
  HostEnvelope,
  NotifyInput,
  NotifyTarget,
  OpenerOption,
  PiBridge,
  RefFileData,
  SubagentRun,
  SubagentRunDetail,
  UpdateState,
  WorktreeResult
} from '../shared/protocol'

const bridge: PiBridge = {
  send(workspace: string, command: HostCommand): void {
    const envelope: CommandEnvelope = { workspace, command }
    ipcRenderer.send('pi:send', envelope)
  },
  onEvent(listener: (envelope: HostEnvelope) => void): () => void {
    const handler = (_event: Electron.IpcRendererEvent, payload: HostEnvelope): void => listener(payload)
    ipcRenderer.on('pi:event', handler)
    return () => ipcRenderer.removeListener('pi:event', handler)
  },
  pickWorkspace(): Promise<string | null> {
    return ipcRenderer.invoke('pi:pick-workspace')
  },
  closeWorkspace(workspace: string): Promise<void> {
    return ipcRenderer.invoke('pi:close-workspace', workspace)
  },
  openPath(path: string): Promise<string | null> {
    return ipcRenderer.invoke('pi:open-path', path)
  },
  showInFolder(path: string): Promise<string | null> {
    return ipcRenderer.invoke('pi:show-in-folder', path)
  },
  pickDirectory(): Promise<string | null> {
    return ipcRenderer.invoke('pi:pick-directory')
  },
  listSystemFonts(): Promise<string[]> {
    return ipcRenderer.invoke('pi:list-fonts')
  },
  listOpeners(): Promise<OpenerOption[]> {
    return ipcRenderer.invoke('pi:list-openers')
  },
  pickRefFiles(): Promise<RefFileData[]> {
    return ipcRenderer.invoke('pi:pick-ref-files')
  },
  readRefFiles(paths: string[]): Promise<RefFileData[]> {
    return ipcRenderer.invoke('pi:read-ref-files', paths)
  },
  readClipboardImage(): Promise<RefFileData | null> {
    return ipcRenderer.invoke('pi:read-clipboard-image')
  },
  gitInfo(path: string): Promise<GitRepoInfo> {
    return ipcRenderer.invoke('pi:git-info', path)
  },
  createWorktree(input: {
    repo: string
    branch: string
    existing: boolean
    target?: string
  }): Promise<WorktreeResult> {
    return ipcRenderer.invoke('pi:create-worktree', input)
  },
  gitCheckout(input: { repo: string; branch: string }): Promise<{ ok: boolean; error?: string }> {
    return ipcRenderer.invoke('pi:git-checkout', input)
  },
  scratchWorkspace(): Promise<string> {
    return ipcRenderer.invoke('pi:scratch-workspace')
  },
  getSettings(): Promise<DesktopSettings> {
    return ipcRenderer.invoke('pi:get-settings')
  },
  updateSettings(patch: Partial<DesktopSettings>): Promise<DesktopSettings> {
    return ipcRenderer.invoke('pi:update-settings', patch)
  },
  openExternal(url: string): Promise<void> {
    return ipcRenderer.invoke('pi:open-external', url)
  },
  appInfo(): Promise<{ version: string; electron: string; node: string; pi: string | null }> {
    return ipcRenderer.invoke('pi:app-info')
  },
  exportDiagnostics(): Promise<{ path: string | null; error?: string }> {
    return ipcRenderer.invoke('pi:export-diagnostics')
  },
  notify(input: NotifyInput): void {
    ipcRenderer.send('pi:notify', input)
  },
  onNotifyClick(listener: (target: NotifyTarget) => void): () => void {
    const handler = (_event: Electron.IpcRendererEvent, target: NotifyTarget): void => listener(target)
    ipcRenderer.on('pi:notify-click', handler)
    return () => ipcRenderer.removeListener('pi:notify-click', handler)
  },
  setBadgeCount(count: number): void {
    ipcRenderer.send('pi:set-badge-count', count)
  },
  checkForUpdates(): Promise<UpdateState> {
    return ipcRenderer.invoke('pi:check-updates')
  },
  downloadUpdate(): Promise<void> {
    return ipcRenderer.invoke('pi:download-update')
  },
  installUpdate(): void {
    ipcRenderer.send('pi:install-update')
  },
  getUpdateState(): Promise<UpdateState> {
    return ipcRenderer.invoke('pi:update-state')
  },
  onUpdateState(listener: (state: UpdateState) => void): () => void {
    const handler = (_event: Electron.IpcRendererEvent, state: UpdateState): void => listener(state)
    ipcRenderer.on('pi:update-state', handler)
    return () => ipcRenderer.removeListener('pi:update-state', handler)
  },
  listSubagentRuns(input: {
    workspace: string
    sessionFile: string | null
    sessionId: string | null
  }): Promise<SubagentRun[]> {
    return ipcRenderer.invoke('pi:list-subagent-runs', input)
  },
  readSubagentRun(input: {
    workspace: string
    sessionFile: string | null
    sessionId: string | null
    runId: string
    agent: string
  }): Promise<SubagentRunDetail | null> {
    return ipcRenderer.invoke('pi:read-subagent-run', input)
  }
}

contextBridge.exposeInMainWorld('pi', bridge)
