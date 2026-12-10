import { execFile } from 'node:child_process'
import { startWebServer, type RunningWebServer } from './server'

interface CliOptions {
  host?: string
  port?: number
  open: boolean
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { open: process.env.PI_HARNESS_WEB_NO_OPEN !== '1' }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--no-open') {
      options.open = false
    } else if (arg === '--open') {
      options.open = true
    } else if (arg === '--port' || arg === '-p') {
      options.port = Number(argv[++index])
    } else if (arg.startsWith('--port=')) {
      options.port = Number(arg.slice('--port='.length))
    } else if (arg === '--hostname' || arg === '--host' || arg === '-H') {
      options.host = argv[++index]
    } else if (arg.startsWith('--host=')) {
      options.host = arg.slice('--host='.length)
    } else if (arg === '--help' || arg === '-h') {
      console.log(`pi-desktop web

用法:
  npm run web:start -- [选项]

选项:
  -H, --host <host>     监听地址，默认 127.0.0.1
  -p, --port <port>     监听端口，默认 30141
      --no-open         不自动打开浏览器
      --open            自动打开浏览器

环境变量:
  PI_HARNESS_WEB_TOKEN             非本机监听时必填的访问令牌
  PI_HARNESS_WEB_DATA              Web 设置与日志目录
  PI_HARNESS_WEB_ALLOWED_ORIGINS   开发代理允许的 Origin
  PI_HARNESS_WORKSPACE             启动后直接进入的工作区
`)
      process.exit(0)
    }
  }
  return options
}

function openBrowser(url: string): void {
  const command =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open'
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url]
  execFile(command, args, (error) => {
    if (error) console.error(`[web] 无法自动打开浏览器: ${String(error)}`)
  })
}

async function main(): Promise<void> {
  const cli = parseArgs(process.argv.slice(2))
  const server: RunningWebServer = await startWebServer({
    host: cli.host,
    port: cli.port
  })
  console.log(`pi-desktop web: ${server.url}`)
  if (server.token) console.log('Access token is required. Use the login page or ?token=<token>.')
  if (cli.open && !server.token) openBrowser(server.url)
  else if (cli.open && server.token) console.log('Set the token on the login page, then press Enter in the browser.')

  let stopping = false
  const stop = async (): Promise<void> => {
    if (stopping) return
    stopping = true
    console.log('\n[web] stopping...')
    await server.close()
    process.exit(0)
  }
  process.on('SIGINT', () => void stop())
  process.on('SIGTERM', () => void stop())
}

main().catch((error) => {
  console.error(`[web] failed to start: ${String(error)}`)
  process.exit(1)
})
