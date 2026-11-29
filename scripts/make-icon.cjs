const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
  html,body{margin:0;background:transparent;width:1024px;height:1024px;overflow:hidden}
  .icon{width:1024px;height:1024px;border-radius:232px;position:relative;
    background:linear-gradient(155deg,#26262a 0%,#141416 52%,#0b0b0d 100%);
    display:grid;place-items:center;overflow:hidden}
  .glow{position:absolute;inset:0;background:radial-gradient(120% 90% at 30% 12%,rgba(122,170,255,.20),transparent 58%)}
  .glyph{position:relative;color:#fff;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif;
    font-size:600px;font-weight:600;line-height:1;letter-spacing:-6px;margin-top:0;transform:translateY(-64px)}
  .dot{position:absolute;right:214px;bottom:214px;width:106px;height:106px;border-radius:50%;
    background:#4176e6;box-shadow:0 0 44px rgba(65,118,230,.55)}
</style></head>
<body><div class="icon"><div class="glow"></div><div class="glyph">π</div><div class="dot"></div></div></body></html>`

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
