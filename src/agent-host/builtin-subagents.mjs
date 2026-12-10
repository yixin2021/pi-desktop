/** pi-subagents 包内扩展入口；全局 npm 副本也使用同样的尾部路径 */
const SUBAGENT_BUNDLE_PATTERN = /pi-subagents[\\/].*bundle[\\/]index\.js$/

/**
 * 内置 pi-subagents 与全局 npm 副本同时存在时，SDK 会因工具重名而报错。
 * 保留内置副本并丢弃其它 pi-subagents 扩展入口，其它扩展原样保留。
 */
export function withoutDuplicateSubagentExtension(result, bundledExtension) {
  const extensions = Array.isArray(result?.extensions) ? result.extensions : []
  const bundled = extensions.find((extension) => extension.path === bundledExtension)
  // 内置副本没注册出工具时保留全局副本，避免两边的加载失败叠加成“没有子代理”
  if (!bundled || !bundled.tools || bundled.tools.size === 0) return result
  const dropped = new Set(
    extensions
      .filter(
        (extension) =>
          extension.path !== bundledExtension &&
          SUBAGENT_BUNDLE_PATTERN.test(String(extension.path ?? ''))
      )
      .map((extension) => extension.path)
  )
  return {
    ...result,
    extensions: extensions.filter(
      (extension) =>
        extension.path === bundledExtension || !SUBAGENT_BUNDLE_PATTERN.test(String(extension.path ?? ''))
    ),
    // 旧副本被丢弃后，它触发的工具重名错误也不再属于本次加载结果
    ...(Array.isArray(result.errors)
      ? { errors: result.errors.filter((error) => !dropped.has(error.path)) }
      : {})
  }
}
