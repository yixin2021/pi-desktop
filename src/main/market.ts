import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { MarketCatalogResult, MarketPackageInfo } from '../shared/protocol'
import { getSettings } from './settings'

const CATALOG_URL = 'https://pi.dev/packages'
const CACHE_TTL = 6 * 60 * 60 * 1000

const TYPE_LABELS: Record<string, string> = {
  extension: '扩展',
  package: '包',
  skill: '技能',
  theme: '主题',
  prompt: '提示词'
}

interface CatalogCache {
  fetchedAt: number
  packages: MarketPackageInfo[]
}

let memory: CatalogCache | null = null
let pending: Promise<MarketCatalogResult> | null = null
let cacheDir: string | null = null
let fetchImpl: typeof fetch = fetch

/** Electron 注入 net.fetch（跟随系统代理）；web server 用 Node 自带 fetch */
export function initMarket(options: { cacheDir: string; fetch?: typeof fetch }): void {
  cacheDir = options.cacheDir
  if (options.fetch) fetchImpl = options.fetch
  memory = null
}

function cachePath(): string {
  if (!cacheDir) throw new Error('market cache dir is not initialized: call initMarket() first')
  return join(cacheDir, 'market-catalog.json')
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
}

function readCache(): CatalogCache | null {
  if (memory) return memory
  try {
    const parsed = JSON.parse(readFileSync(cachePath(), 'utf8')) as CatalogCache
    if (Array.isArray(parsed.packages) && parsed.packages.length > 0) {
      memory = parsed
      return memory
    }
  } catch {
    // 没有缓存或缓存损坏时按未命中处理
  }
  return null
}

function writeCache(cache: CatalogCache): void {
  try {
    writeFileSync(cachePath(), JSON.stringify(cache), 'utf8')
  } catch {
    // 缓存写失败不影响本次结果
  }
}

function attrOf(tag: string, name: string): string | null {
  const matched = new RegExp(`${name}="([^"]*)"`).exec(tag)
  return matched ? decodeEntities(matched[1]) : null
}

/** 从 pi.dev/packages 的服务端 HTML 里解析目录卡片 */
export function parseMarketCatalog(html: string): MarketPackageInfo[] {
  const items: Array<{ pkg: MarketPackageInfo; downloads: number }> = []
  const seen = new Set<string>()
  for (const block of html.match(/<article\b[^>]*>[\s\S]*?<\/article>/g) ?? []) {
    if (!block.includes('data-package-card="true"')) continue
    const openTag = block.slice(0, block.indexOf('>') + 1)
    const name = attrOf(openTag, 'data-package-name')
    if (!name || seen.has(name)) continue
    const desc = /<p class="packages-desc">([\s\S]*?)<\/p>/.exec(block)?.[1] ?? ''
    const description = decodeEntities(desc.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
    if (!description) continue
    const types = (attrOf(openTag, 'data-package-types') ?? '').split(/[\s,]+/).filter(Boolean)
    const downloads = Number(attrOf(openTag, 'data-package-downloads') ?? 0) || 0
    seen.add(name)
    items.push({
      pkg: {
        source: `npm:${name}`,
        name,
        description,
        tags: types.map((type) => TYPE_LABELS[type] ?? type),
        featured: downloads >= 500_000
      },
      downloads
    })
  }
  return items.sort((a, b) => b.downloads - a.downloads).map((item) => item.pkg)
}

/** 拉取在线插件目录：优先内存/磁盘缓存，失败时回退到上次成功的结果 */
export async function marketCatalog(force = false): Promise<MarketCatalogResult> {
  const cached = readCache()
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
    return { packages: cached.packages, fetchedAt: cached.fetchedAt, cached: true }
  }
  if (pending) return pending
  pending = (async (): Promise<MarketCatalogResult> => {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 12_000)
      let response: Response
      try {
        response = await fetchImpl(CATALOG_URL, { signal: controller.signal })
      } finally {
        clearTimeout(timer)
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const packages = parseMarketCatalog(await response.text())
      if (packages.length === 0) {
        throw new Error(
          getSettings().locale === 'en' ? 'the catalog is empty' : '目录为空'
        )
      }
      memory = { fetchedAt: Date.now(), packages }
      writeCache(memory)
      return { packages, fetchedAt: memory.fetchedAt, cached: false }
    } catch (error) {
      const fallback = readCache()
      return {
        packages: fallback?.packages ?? [],
        fetchedAt: fallback?.fetchedAt ?? null,
        cached: !!fallback,
        error: error instanceof Error ? error.message : String(error)
      }
    } finally {
      pending = null
    }
  })()
  return pending
}
