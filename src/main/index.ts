import { app, BrowserWindow, Menu, dialog, ipcMain, screen, shell } from 'electron'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { CommandEnvelope, DesktopSettings, HostEvent } from '../shared/protocol'
import { getSettings, rememberWorkspace, updateSettings } from './settings'
import { isExistingWorkspace, WorkspaceManager } from './workspace-manager'

const isDev = !app.isPackaged

// 开发/并行测试：用独立 userData，避免和已运行实例抢单实例锁
if (process.env.PI_DESKTOP_USER_DATA) {
  app.setPath('userData', process.env.PI_DESKTOP_USER_DATA)
}

// 开发/自动化：允许通过环境变量打开 CDP 端口，便于无点击验证
if (process.env.PI_DESKTOP_DEBUG_PORT) {
  app.commandLine.appendSwitch('remote-debugging-port', process.env.PI_DESKTOP_DEBUG_PORT)
}

let mainWindow: BrowserWindow | null = null
let manager: WorkspaceManager | null = null

function log(line: string): void {
  console.log(line)
  try {
    const dir = join(app.getPath('userData'), 'logs')
    mkdirSync(dir, { recursive: true })
    appendFileSync(join(dir, 'agent-host.log'), `${new Date().toISOString()} ${line}\n`)
  } catch {
    // 日志失败不影响主流程
  }
}

function broadcast(workspace: string, event: HostEvent): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('pi:event', { workspace, event })
  }
}

function windowBoundsFromSettings(): { x?: number; y?: number; width: number; height: number } {
  const saved = getSettings().windowBounds
  if (!saved) return { width: 1240, height: 820 }
  const { x, y } = saved
  if (x === undefined || y === undefined) return saved
  const visible = screen.getAllDisplays().some(({ workArea }) => {
    return (
      x < workArea.x + workArea.width &&
      x + saved.width > workArea.x &&
      y < workArea.y + workArea.height &&
      y + saved.height > workArea.y
    )
  })
  // 显示器变化后旧坐标可能落在屏幕外，此时交给 Electron 重新居中
  return visible ? saved : { width: saved.width, height: saved.height }
}

function createWindow(): void {
  const saved = windowBoundsFromSettings()
  mainWindow = new BrowserWindow({
    width: saved.width,
    height: saved.height,
    x: saved.x,
    y: saved.y,
    minWidth: 900,
    minHeight: 600,
    show: false,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 15 },
    backgroundColor: '#ffffff',
    title: 'Pi Desktop',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (devUrl && url.startsWith(devUrl)) return
    event.preventDefault()
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
  })

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // 开发/自动化：PI_DESKTOP_CAPTURE=/path/shot.png 时截图窗口，便于无人值守验证 UI
  const capturePath = process.env.PI_DESKTOP_CAPTURE
  if (capturePath) {
    mainWindow.webContents.once('did-finish-load', () => {
      const delay = Number(process.env.PI_DESKTOP_CAPTURE_DELAY ?? 5000)
      setTimeout(() => {
        void mainWindow?.webContents
          .capturePage()
          .then((image) => {
            writeFileSync(capturePath, image.toPNG())
            log(`[capture] ${capturePath}`)
          })
          .catch((error: unknown) => log(`[capture] failed ${String(error)}`))
      }, delay)
    })
  }

  mainWindow.on('close', () => {
    const bounds = mainWindow?.getBounds()
    if (bounds) updateSettings({ windowBounds: bounds })
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

function buildMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'Pi Desktop',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' }
      ]
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新载入' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全屏' }
      ]
    },
    {
      label: '窗口',
      submenu: [{ role: 'minimize', label: '最小化' }, { role: 'zoom', label: '缩放' }, { role: 'close', label: '关闭' }]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

let piVersionCache: string | null | undefined

/** 打包进应用的 pi SDK 版本（关于页展示） */
function bundledPiVersion(): string | null {
  if (piVersionCache !== undefined) return piVersionCache
  const file = join(
    app.getAppPath(),
    'node_modules',
    '@earendil-works',
    'pi-coding-agent',
    'package.json'
  )
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as { version?: string }
    piVersionCache = parsed.version ?? null
  } catch {
    piVersionCache = null
  }
  return piVersionCache
}

function registerIpc(): void {
  ipcMain.on('pi:send', (_event, envelope: CommandEnvelope) => {
    if (!envelope || typeof envelope.workspace !== 'string' || !envelope.command) return
    if (!isExistingWorkspace(envelope.workspace)) {
      broadcast(envelope.workspace, { type: 'error', message: `工作区不存在：${envelope.workspace}` })
      return
    }
    manager?.send(envelope.workspace, envelope.command)
  })

  ipcMain.handle('pi:pick-workspace', async (): Promise<string | null> => {
    const result = await dialog.showOpenDialog({
      title: '选择工作区',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const path = result.filePaths[0]
    rememberWorkspace(path)
    return path
  })

  ipcMain.handle('pi:get-settings', (): DesktopSettings => getSettings())

  ipcMain.handle('pi:update-settings', (_event, patch: Partial<DesktopSettings>): DesktopSettings =>
    updateSettings(patch)
  )

  ipcMain.handle('pi:close-workspace', async (_event, workspace: string) => {
    if (typeof workspace !== 'string' || !workspace) return
    manager?.disposeWorkspace(workspace)
    const settings = getSettings()
    updateSettings({
      recentWorkspaces: settings.recentWorkspaces.filter((item) => item !== workspace),
      ...(settings.workspace === workspace ? { workspace: null, lastSessionFile: null } : {})
    })
  })

  ipcMain.handle('pi:open-path', async (_event, path: string) => {
    if (typeof path !== 'string' || !existsSync(path)) return '文件不存在'
    const error = await shell.openPath(path)
    return error || null
  })

  ipcMain.handle('pi:show-in-folder', (_event, path: string) => {
    if (typeof path !== 'string' || !path) return '路径为空'
    if (!existsSync(path)) return '文件不存在'
    shell.showItemInFolder(path)
    return null
  })

  ipcMain.handle('pi:open-external', async (_event, url: string) => {
    if (/^https?:\/\//i.test(url)) await shell.openExternal(url)
  })

  ipcMain.handle('pi:app-info', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node,
    pi: bundledPiVersion()
  }))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    app.setName('Pi Desktop')
    buildMenu()
    registerIpc()
    createWindow()

    manager = new WorkspaceManager({
      onEvent: broadcast,
      onLog: log,
      onExit: (workspace, { code, restarted }) => {
        log(`[workspace] host exited ws=${workspace} code=${code} restarted=${restarted}`)
        if (restarted) {
          broadcast(workspace, { type: 'notice', level: 'warn', text: 'agent 进程已退出，正在自动重连…' })
        }
      }
    })

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  manager?.disposeAll()
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  manager?.disposeAll()
})
