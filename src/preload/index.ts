import { contextBridge, ipcRenderer } from 'electron'
import type {
  CommandEnvelope,
  DesktopSettings,
  HostCommand,
  HostEnvelope,
  PiBridge,
  RefFileData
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
  pickRefFiles(): Promise<RefFileData[]> {
    return ipcRenderer.invoke('pi:pick-ref-files')
  },
  readRefFiles(paths: string[]): Promise<RefFileData[]> {
    return ipcRenderer.invoke('pi:read-ref-files', paths)
  },
  readClipboardImage(): Promise<RefFileData | null> {
    return ipcRenderer.invoke('pi:read-clipboard-image')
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
  }
}

contextBridge.exposeInMainWorld('pi', bridge)
