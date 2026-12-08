import type {
  BrowserState,
  DesktopSettings,
  HostCommand,
  HostEnvelope,
  MobileAccessInfo,
  PiBridge,
  RefFileData
} from '../../shared/protocol'

const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const MAX_TEXT_BYTES = 256 * 1024

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {})
    }
  })
  if (!response.ok) {
    const detail = await response.text()
    throw new Error(detail || `HTTP ${response.status}`)
  }
  return (await response.json()) as T
}

function fileToRef(file: File): Promise<RefFileData> {
  const base = { path: file.name, name: file.name, size: file.size }
  const image = file.type.startsWith('image/')
  if (image && file.size > MAX_IMAGE_BYTES) {
    return Promise.resolve({ ...base, kind: 'image', mimeType: file.type, error: '图片超过 8 MB' })
  }
  if (!image && file.size > MAX_TEXT_BYTES) {
    return Promise.resolve({ ...base, kind: 'binary', mimeType: file.type, error: '文件超过 256 KB' })
  }
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onerror = () => resolve({ ...base, kind: 'binary', error: '读取失败' })
    reader.onload = () => {
      const result = reader.result
      if (typeof result !== 'string') {
        resolve({ ...base, kind: 'binary', error: '读取失败' })
        return
      }
      resolve(
        image
          ? { ...base, kind: 'image', mimeType: file.type, dataUrl: result }
          : { ...base, kind: 'text', mimeType: file.type, content: result }
      )
    }
    if (image) reader.readAsDataURL(file)
    else reader.readAsText(file)
  })
}

function pickFiles(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.onchange = () => resolve(Array.from(input.files ?? []))
    input.click()
  })
}

function webMobileAccessInfo(): MobileAccessInfo {
  return {
    enabled: false,
    running: false,
    port: 0,
    urls: [],
    code: null,
    remoteEnabled: false,
    remoteRunning: false,
    remoteUrl: null,
    remoteProvider: null,
    remoteExpiresAt: null
  }
}

export function installWebBridge(): void {
  if (window.pi) return
  document.documentElement.dataset.runtime = 'web'

  const hostListeners = new Set<(envelope: HostEnvelope) => void>()
  let reconnectTimer: number | null = null
  let reconnectDelay = 1000
  const connectEvents = (): void => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(`${protocol}//${window.location.host}/api/events`)
    socket.onopen = () => {
      reconnectDelay = 1000
    }
    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as {
          kind: 'host'
          workspace: string
          event: HostEnvelope['event']
        }
        if (payload.kind !== 'host') return
        for (const listener of hostListeners) {
          listener({ workspace: payload.workspace, event: payload.event })
        }
      } catch {
        // 忽略无法解析的事件
      }
    }
    socket.onerror = () => {
      socket.close()
    }
    socket.onclose = () => {
      if (reconnectTimer !== null) return
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null
        connectEvents()
      }, reconnectDelay)
      reconnectDelay = Math.min(reconnectDelay * 2, 10_000)
    }
  }
  connectEvents()

  const bridge: PiBridge = {
    runtime: 'web',
    send(workspace: string, command: HostCommand): void {
      void api('/api/command', {
        method: 'POST',
        body: JSON.stringify({ workspace, command })
      }).catch((error) => console.error('[pi-mobile] command failed', error))
    },
    onEvent(listener) {
      hostListeners.add(listener)
      return () => hostListeners.delete(listener)
    },
    terminalStart(): Promise<string> {
      return Promise.reject(new Error('手机浏览器暂不支持内置终端'))
    },
    terminalWrite() {},
    terminalResize() {},
    terminalStop() {},
    onTerminalData() {
      return () => undefined
    },
    onTerminalExit() {
      return () => undefined
    },
    async pickWorkspace(): Promise<string | null> {
      const path = window.prompt('输入电脑上的项目绝对路径')
      if (!path?.trim()) return null
      const result = await api<{ ok: boolean; path?: string }>('/api/workspace/validate', {
        method: 'POST',
        body: JSON.stringify({ path: path.trim() })
      })
      if (!result.ok || !result.path) {
        window.alert('目录不存在，或当前账号没有访问权限')
        return null
      }
      return result.path
    },
    async closeWorkspace(workspace: string): Promise<void> {
      await api('/api/workspace/close', {
        method: 'POST',
        body: JSON.stringify({ workspace })
      })
    },
    openPath(): Promise<string | null> {
      return Promise.resolve('手机浏览器不能打开电脑上的文件')
    },
    showInFolder(): Promise<string | null> {
      return Promise.resolve('手机浏览器不能定位电脑上的文件')
    },
    pickDirectory(): Promise<string | null> {
      return Promise.resolve(null)
    },
    async listSystemFonts(): Promise<string[]> {
      return api<string[]>('/api/fonts')
    },
    async listOpeners() {
      return api('/api/openers')
    },
    async pickRefFiles(): Promise<RefFileData[]> {
      const files = await pickFiles()
      return Promise.all(files.map(fileToRef))
    },
    readRefFiles(): Promise<RefFileData[]> {
      return Promise.resolve([])
    },
    async readClipboardImage(): Promise<RefFileData | null> {
      try {
        const items = await navigator.clipboard.read()
        for (const item of items) {
          const type = item.types.find((candidate) => candidate.startsWith('image/'))
          if (!type) continue
          const blob = await item.getType(type)
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.onerror = () => reject(reader.error)
            reader.readAsDataURL(blob)
          })
          return {
            path: 'clipboard',
            name: 'clipboard.png',
            size: blob.size,
            kind: 'image',
            mimeType: type,
            dataUrl
          }
        }
      } catch {
        // 浏览器不支持或用户拒绝剪贴板权限
      }
      return null
    },
    async gitInfo(path: string) {
      return api(`/api/git?repo=${encodeURIComponent(path)}`)
    },
    async createWorktree(input) {
      return api('/api/git/worktree', {
        method: 'POST',
        body: JSON.stringify(input)
      })
    },
    async gitCheckout(input) {
      return api('/api/git/checkout', {
        method: 'POST',
        body: JSON.stringify(input)
      })
    },
    async scratchWorkspace(): Promise<string> {
      const result = await api<{ path: string }>('/api/scratch')
      return result.path
    },
    async getSettings(): Promise<DesktopSettings> {
      return api<DesktopSettings>('/api/settings')
    },
    async updateSettings(patch: Partial<DesktopSettings>): Promise<DesktopSettings> {
      return api<DesktopSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch)
      })
    },
    async openExternal(url: string): Promise<void> {
      window.open(url, '_blank', 'noopener,noreferrer')
    },
    async browserOpen(url?: string): Promise<void> {
      if (url) window.open(url, '_blank', 'noopener,noreferrer')
    },
    async browserNavigate(url: string): Promise<void> {
      window.open(url, '_blank', 'noopener,noreferrer')
    },
    async browserAction() {},
    browserLayout() {},
    async browserGetState(): Promise<BrowserState> {
      return {
        url: '',
        title: '',
        loading: false,
        canGoBack: false,
        canGoForward: false
      }
    },
    onBrowserState() {
      return () => undefined
    },
    onBrowserOpenRequest() {
      return () => undefined
    },
    async appInfo() {
      return api('/api/info')
    },
    async exportDiagnostics() {
      return { path: null, error: '手机浏览器不能导出电脑上的诊断文件' }
    },
    notify(input) {
      if (typeof Notification === 'undefined') return
      if (Notification.permission === 'granted') {
        new Notification(input.title, { body: input.body })
      } else if (Notification.permission !== 'denied') {
        void Notification.requestPermission().then((permission) => {
          if (permission === 'granted') new Notification(input.title, { body: input.body })
        })
      }
    },
    onNotifyClick() {
      return () => undefined
    },
    setBadgeCount(count: number): void {
      document.title = count > 0 ? `(${count}) Pi Harness` : 'Pi Harness'
    },
    async checkForUpdates() {
      const info = await api<{ version: string }>('/api/info')
      return { status: 'latest', currentVersion: info.version }
    },
    downloadUpdate(): Promise<void> {
      return Promise.resolve()
    },
    installUpdate() {},
    async getUpdateState() {
      const info = await api<{ version: string }>('/api/info')
      return { status: 'latest', currentVersion: info.version }
    },
    onUpdateState() {
      return () => undefined
    },
    async marketCatalog(force = false) {
      return api(`/api/market${force ? '?force=1' : ''}`)
    },
    async listSubagentRuns(input) {
      const query = new URLSearchParams({
        workspace: input.workspace,
        sessionFile: input.sessionFile ?? '',
        sessionId: input.sessionId ?? ''
      })
      return api(`/api/subagent-runs?${query}`)
    },
    async readSubagentRun(input) {
      const query = new URLSearchParams({
        workspace: input.workspace,
        sessionFile: input.sessionFile ?? '',
        sessionId: input.sessionId ?? '',
        runId: input.runId,
        agent: input.agent
      })
      return api(`/api/subagent-run?${query}`)
    },
    getMobileAccessInfo(): Promise<MobileAccessInfo> {
      return Promise.resolve(webMobileAccessInfo())
    },
    configureMobileAccess(): Promise<MobileAccessInfo> {
      return Promise.resolve(webMobileAccessInfo())
    },
    rotateMobileAccessCode(): Promise<MobileAccessInfo> {
      return Promise.resolve(webMobileAccessInfo())
    }
  }

  window.pi = bridge
}
