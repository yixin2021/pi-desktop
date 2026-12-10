export interface MarketPackage {
  source: string
  name: string
  description: string
  tags: string[]
  featured?: boolean
}

/** 随应用内置、不能再从插件市场安装的包 */
const BUNDLED_PACKAGE_SOURCES = new Set(['npm:pi-subagents'])

export function isBundledPackage(source: string): boolean {
  return BUNDLED_PACKAGE_SOURCES.has(source)
}

/** 内置精选在前，在线目录补充其余包；同源时保留中文精选说明 */
export function mergeMarketPackages(
  curated: MarketPackage[],
  remote: MarketPackage[]
): MarketPackage[] {
  const visibleCurated = curated.filter((pkg) => !isBundledPackage(pkg.source))
  const seen = new Set(visibleCurated.map((pkg) => pkg.source))
  return [
    ...visibleCurated,
    ...remote.filter((pkg) => !seen.has(pkg.source) && !isBundledPackage(pkg.source))
  ]
}

/**
 * 插件市场默认展示的精选包。来源：pi.dev/packages 目录。
 * featured = 作者/官方生态常用包，排在前面。
 */
export const PACKAGE_MARKET: MarketPackage[] = [
  {
    source: 'npm:pi-memory',
    name: 'pi-memory',
    description: '跨日志与 scratchpad 的语义检索记忆',
    tags: ['记忆'],
    featured: true
  },
  {
    source: 'npm:pi-lens',
    name: 'pi-lens',
    description: '实时 LSP、lint、格式化与类型反馈',
    tags: ['代码质量'],
    featured: true
  },
  {
    source: 'npm:pi-web-access',
    name: 'pi-web-access',
    description: '网页搜索、抓取、仓库克隆、PDF/视频解析',
    tags: ['联网'],
    featured: true
  },
  {
    source: 'npm:cc-safety-net',
    name: 'cc-safety-net',
    description: '拦截破坏性命令与敏感文件访问',
    tags: ['安全'],
    featured: true
  },
  {
    source: 'npm:pi-cache-optimizer',
    name: 'pi-cache-optimizer',
    description: '优化提示缓存命中，降低长会话成本',
    tags: ['成本']
  },
  {
    source: 'npm:pi-chrome-use',
    name: 'pi-chrome-use',
    description: '通过 Chrome 扩展驱动浏览器操作',
    tags: ['浏览器']
  },
  {
    source: 'npm:pi-mcp-adapter',
    name: 'pi-mcp-adapter',
    description: '把 MCP 服务适配为 pi 工具',
    tags: ['MCP']
  },
  {
    source: 'npm:pi-simplify',
    name: 'pi-simplify',
    description: '审查改动，检查可读性与可维护性',
    tags: ['代码质量']
  },
  {
    source: 'npm:@tintinweb/pi-subagents',
    name: '@tintinweb/pi-subagents',
    description: '类 Claude Code 的子代理与编排',
    tags: ['子代理']
  },
  {
    source: 'npm:pi-agent-computer-use',
    name: 'pi-agent-computer-use',
    description: 'Windows、浏览器与桌面 UI 控制',
    tags: ['自动化']
  },
  {
    source: 'npm:smartcompact',
    name: 'smartcompact',
    description: '在自然停顿点压缩长会话以节省成本',
    tags: ['上下文']
  }
]
