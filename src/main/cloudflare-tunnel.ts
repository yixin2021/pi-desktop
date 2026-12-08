import { spawn, spawnSync, type ChildProcessByStdio } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Readable } from 'node:stream'

const QUICK_TUNNEL_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i
const START_TIMEOUT_MS = 30_000
const RATE_LIMIT_PATTERN = /\b429\b|rate limit|too many requests/i

interface CloudflareTunnelOptions {
  resourcesPath: string
  appRoot: string
  isPackaged: boolean
  text: (zh: string, english: string) => string
  onLog: (line: string) => void
}

interface CloudflareTunnelState {
  running: boolean
  url: string | null
  error: string | null
  provider: 'cloudflare' | null
  expiresAt: number | null
  warning: string | null
}

interface LaunchResult {
  url: string | null
  error: string | null
}

function candidateBinaries(options: CloudflareTunnelOptions): string[] {
  const bundled = options.isPackaged
    ? join(options.resourcesPath, 'cloudflared', 'cloudflared')
    : join(options.appRoot, 'resources', 'cloudflared', 'cloudflared')
  return [bundled, 'cloudflared']
}

function resolveBinary(options: CloudflareTunnelOptions): string | null {
  for (const candidate of candidateBinaries(options)) {
    if (!candidate.includes('/')) return candidate
    if (!existsSync(candidate)) continue
    const check = spawnSync(candidate, ['--version'], { encoding: 'utf8', timeout: 5_000 })
    if (check.status === 0) return candidate
  }
  return null
}

function friendlyExitError(
  code: number | null,
  signal: NodeJS.Signals | null,
  output: string,
  text: CloudflareTunnelOptions['text']
): string {
  if (RATE_LIMIT_PATTERN.test(output)) {
    return text(
      'Cloudflare 临时隧道暂时限流，请稍后重试。',
      'Cloudflare Quick Tunnel is temporarily rate limited. Try again later.'
    )
  }
  const detail = output
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(-3)
    .join(' ')
  const reason = signal ?? code ?? 'unknown'
  return text(
    `Cloudflare 隧道已退出（${reason}）${detail ? `：${detail}` : ''}`,
    `Cloudflare tunnel exited (${reason})${detail ? `: ${detail}` : ''}`
  )
}

/**
 * 管理临时公网入口。
 * Quick Tunnel 没有域名要求，适合开发时临时从外网访问。
 */
export class CloudflareTunnel {
  private child: ChildProcessByStdio<null, Readable, Readable> | null = null
  private url: string | null = null
  private error: string | null = null
  private provider: 'cloudflare' | null = null
  private expiresAt: number | null = null
  private warning: string | null = null
  private stopping = false
  private startPromise: Promise<void> | null = null

  constructor(private options: CloudflareTunnelOptions) {}

  state(): CloudflareTunnelState {
    return {
      running: this.child !== null && this.url !== null,
      url: this.url,
      error: this.error,
      provider: this.provider,
      expiresAt: this.expiresAt,
      warning: this.warning
    }
  }

  async start(port: number): Promise<CloudflareTunnelState> {
    if (this.child && this.url) return this.state()
    if (this.startPromise) {
      await this.startPromise
      return this.state()
    }
    await this.terminateChild()

    const binary = resolveBinary(this.options)
    this.startPromise = new Promise<void>((resolve) => {
      void this.startProviders(port, binary).finally(resolve)
    })

    try {
      await this.startPromise
    } finally {
      this.startPromise = null
    }
    return this.state()
  }

  async stop(): Promise<void> {
    this.stopping = true
    this.url = null
    this.error = null
    this.provider = null
    this.expiresAt = null
    this.warning = null
    await this.terminateChild()
  }

  private async startProviders(port: number, binary: string | null): Promise<void> {
    this.stopping = false
    this.error = null
    this.url = null
    this.provider = null
    this.expiresAt = null
    this.warning = null

    let cloudflareError: string
    if (binary) {
      const target = `http://127.0.0.1:${port}`
      const result = await this.launch({
        command: binary,
        args: ['tunnel', '--url', target, '--no-autoupdate', '--loglevel', 'info'],
        urlPattern: QUICK_TUNNEL_URL,
        provider: 'cloudflare',
        timeoutMessage: this.options.text(
          'Cloudflare 公网地址获取超时，请检查网络连接。',
          'Timed out while obtaining a Cloudflare public address. Check the network connection.'
        )
      })
      if (result.url) {
        this.provider = 'cloudflare'
        this.url = result.url
        this.options.onLog(`[cloudflare] quick tunnel ${result.url}`)
        return
      }
      cloudflareError =
        result.error ??
        this.options.text('Cloudflare 隧道启动失败。', 'Failed to start the Cloudflare tunnel.')
    } else {
      cloudflareError = this.options.text(
        '未找到 cloudflared。开发环境请安装 cloudflared，打包环境需要包含内置 cloudflared。',
        'cloudflared was not found. Install it for development, or include the bundled binary in the packaged app.'
      )
    }

    this.error = cloudflareError
    this.options.onLog(`[tunnel] ${this.error}`)
  }

  private launch(input: {
    command: string
    args: string[]
    urlPattern: RegExp
    provider: 'cloudflare'
    timeoutMessage: string
  }): Promise<LaunchResult> {
    this.stopping = false
    const child = spawn(input.command, input.args, { stdio: ['ignore', 'pipe', 'pipe'] })
    this.child = child

    return new Promise((resolve) => {
      let settled = false
      let output = ''
      const finish = (result: LaunchResult): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(result)
      }
      const timer = setTimeout(() => {
        finish({ url: null, error: input.timeoutMessage })
        void this.terminateChild()
      }, START_TIMEOUT_MS)
      timer.unref()

      const inspect = (chunk: Buffer): void => {
        const text = chunk.toString('utf8')
        output = `${output}${text}`.slice(-16_384)
        const matched = output.match(input.urlPattern)
        if (!matched) return
        finish({ url: matched[0], error: null })
      }

      child.stdout.on('data', inspect)
      child.stderr.on('data', inspect)
      child.once('error', (error) => {
        if (this.child === child) this.child = null
        finish({
          url: null,
          error: this.options.text(
            `${input.provider} 隧道启动失败：${String(error)}`,
            `Failed to start the ${input.provider} tunnel: ${String(error)}`
          )
        })
      })
      child.once('exit', (code, signal) => {
        const unexpected = !this.stopping
        const current = this.child === child
        if (current) {
          this.child = null
          this.url = null
          this.provider = null
          this.expiresAt = null
          this.warning = null
        }
        if (unexpected && current) {
          const error = friendlyExitError(code, signal, output, this.options.text)
          this.error = error
          this.options.onLog(`[${input.provider}] ${error}`)
          if (!settled) {
            finish({ url: null, error })
            return
          }
        }
        if (!settled) {
          finish({ url: null, error: this.error })
          return
        }
        finish({ url: this.url, error: this.error })
      })
    })
  }

  private async terminateChild(): Promise<void> {
    const child = this.child
    this.child = null
    if (!child) return
    child.kill('SIGTERM')
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        if (!child.killed) child.kill('SIGKILL')
        resolve()
      }, 3_000)
      timer.unref()
      child.once('exit', () => {
        clearTimeout(timer)
        resolve()
      })
    })
  }
}
