const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

/*
 * 白底 + 深色 Pi 方块 logo：路径与渲染进程的 PiLogo.tsx 完全一致，
 * 保证 Dock / 安装包图标和界面左上角的标识是同一个图形。
 */
const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
  html,body{margin:0;background:transparent;width:1024px;height:1024px;overflow:hidden}
  /* 按 macOS 图标网格留白：1024 画布里圆角方块 824，四周 100 透明边距 */
  .icon{width:824px;height:824px;margin:100px;border-radius:186px;position:relative;
    background:#ffffff;
    display:grid;place-items:center;overflow:hidden;
    box-shadow:inset 0 0 0 2px rgba(0,0,0,0.08)}
  /* 图形约占方块 75%，与其他 Dock 图标填满方块的比例接近 */
  .logo{width:620px;height:620px;color:#17181a}
</style></head>
<body><div class="icon">
  <svg class="logo" viewBox="0 0 800 800" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d="M165.29 165.29H517.36V400H400V282.65H165.29Z"/>
    <path d="M165.29 282.65H282.65V400H400V517.36H282.65V634.72H165.29Z"/>
    <path d="M517.36 400H634.72V634.72H517.36Z"/>
  </svg>
</div></body></html>`

app.disableHardwareAcceleration()

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 1024,
    height: 1024,
    show: false,
    frame: false,
    transparent: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: { offscreen: true }
  })
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  await new Promise((resolve) => setTimeout(resolve, 900))
  const image = await win.webContents.capturePage()
  const out = process.argv[2] ?? path.join(__dirname, '..', 'build', 'icon.png')
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, image.toPNG())
  console.log('[icon] wrote', out, image.getSize())
  app.quit()
})
