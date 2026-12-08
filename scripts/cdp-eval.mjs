// 无点击测试工具：通过 Chrome DevTools Protocol 在渲染进程里执行表达式并截图。
// 用法：node scripts/cdp-eval.mjs 9223 "<js 表达式>" /tmp/out.png
import { writeFileSync } from 'node:fs'

const port = process.argv[2] ?? '9223'
const expression = process.argv[3] ?? 'document.title'
const shotPath = process.argv[4]

const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
// 内置浏览器是独立的 WebContentsView，也会出现在 target 列表里；优先选应用主页面。
const page =
  targets.find(
    (target) =>
      target.type === 'page' &&
      (target.title === 'Pi Harness' || target.url.startsWith('http://localhost:'))
  ) ?? targets.find((target) => target.type === 'page')
if (!page) throw new Error('no page target')

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true })
  ws.addEventListener('error', reject, { once: true })
})

let nextId = 0
const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId
    const onMessage = (event) => {
      const data = JSON.parse(event.data)
      if (data.id !== id) return
      ws.removeEventListener('message', onMessage)
      if (data.error) reject(new Error(JSON.stringify(data.error)))
      else resolve(data.result)
    }
    ws.addEventListener('message', onMessage)
    ws.send(JSON.stringify({ id, method, params }))
  })

const evaluated = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
console.log(JSON.stringify(evaluated.result?.value ?? evaluated.result ?? null))

if (shotPath) {
  const shot = await call('Page.captureScreenshot', { format: 'png' })
  writeFileSync(shotPath, Buffer.from(shot.data, 'base64'))
  console.log(`screenshot ${shotPath}`)
}

ws.close()
