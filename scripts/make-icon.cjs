const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
  html,body{margin:0;background:transparent;width:1024px;height:1024px;overflow:hidden}
  /* 纯色扁平风格，与 Pi Agent 官方图标一致 */
  .icon{width:1024px;height:1024px;border-radius:232px;position:relative;
    background:#17181a;
    display:grid;place-items:center;overflow:hidden}
  .glyph{position:relative;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif;
    font-size:600px;font-weight:600;line-height:1;letter-spacing:-6px;margin-top:0;transform:translateY(-64px)}
  .dot{position:absolute;right:214px;bottom:214px;width:106px;height:106px;border-radius:50%;
    background:#0a84ff}
</style></head>
<body><div class="icon"><div class="glyph">π</div><div class="dot"></div></div></body></html>`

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
