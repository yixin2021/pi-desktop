/**
 * 凭据来源判定。
 *
 * 同一个供应商的凭据可能来自两处：auth.json（登录拿到）或 models.json（手填 apiKey）。
 * 两者能清理的东西不同——前者是「退出登录」，后者只能清除本地 key。
 * 混为一谈时，自定义供应商会显示「退出登录」，点了却什么都没发生。
 */

/** 从 models.json 的 providers 里找出显式写了 apiKey 的供应商 id */
export function apiKeyProviderIds(modelsJson) {
  const providers = modelsJson?.providers
  if (!providers || typeof providers !== 'object') return new Set()
  return new Set(
    Object.entries(providers)
      .filter(([, entry]) => typeof entry?.apiKey === 'string' && entry.apiKey.length > 0)
      .map(([id]) => id)
  )
}

/**
 * 决定该显示哪种凭据操作。
 * - 'models'：models.json 里有 apiKey，只能「清除 API Key」
 * - 'auth'：auth.json 里有登录凭据，可以「退出登录」
 * - null：没有凭据
 * models.json 优先：同一供应商两处都有时，先清掉手填的 key 更符合预期。
 */
export function credentialSourceFor(providerId, apiKeyIds, authConfigured) {
  if (apiKeyIds?.has?.(providerId)) return 'models'
  return authConfigured ? 'auth' : null
}
