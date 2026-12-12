/**
 * 供应商模型自动发现。
 *
 * 之前新增自定义供应商必须手输模型 id，用户得先去对方文档里翻一遍名字，
 * 填错就只能等请求失败才发现。这里按各家约定拉一次模型目录：
 * OpenAI 兼容的 `GET /v1/models` 覆盖了绝大多数端点，其余走各自的公开接口。
 */

/** 拉取超时：宁可让用户手动填，也不要把界面卡住 */
const DISCOVERY_TIMEOUT_MS = 15_000

/** 单次最多接受这么多模型，防止某个端点返回上万条把配置文件撑爆 */
const MAX_DISCOVERED_MODELS = 500

/** 把用户可能省略的 /v1 补上，但不要把人家的路径改坏 */
export function modelsEndpointFor(baseUrl, api = 'openai-completions') {
  const trimmed = String(baseUrl ?? '').trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  if (!/^https?:\/\//i.test(trimmed)) return ''
  // 已经指向 /models 就直接用
  if (/\/models$/i.test(trimmed)) return trimmed
  if (api === 'anthropic-messages') {
    // Anthropic 用 /v1/models，鉴权头也不一样，由调用方处理
    return trimmed.endsWith('/v1') ? `${trimmed}/models` : `${trimmed}/v1/models`
  }
  if (api === 'google-generative-ai') {
    return trimmed.endsWith('/v1') ? `${trimmed}/models` : `${trimmed}/v1beta/models`
  }
  // OpenAI 兼容：多数端点接受带与不带 /v1 两种写法，优先带 /v1
  return trimmed.endsWith('/v1') ? `${trimmed}/models` : `${trimmed}/v1/models`
}

/** 从各式响应里挑出模型数组：OpenAI 是 data[]，Anthropic 是 data[]，Gemini 是 models[] */
function modelsFromPayload(payload) {
  if (!payload || typeof payload !== 'object') return []
  const list = Array.isArray(payload.data)
    ? payload.data
    : Array.isArray(payload.models)
      ? payload.models
      : Array.isArray(payload)
        ? payload
        : []
  return list
}

/** Gemini 的 id 带 "models/" 前缀，写进配置要去掉 */
function normalizeModelId(raw) {
  const id = String(raw ?? '').trim()
  if (!id) return ''
  return id.replace(/^models\//i, '')
}

export function normalizeDiscoveredModels(payload) {
  const out = []
  const seen = new Set()
  for (const entry of modelsFromPayload(payload)) {
    const raw =
      typeof entry === 'string'
        ? entry
        : entry?.id ?? entry?.name ?? entry?.model ?? ''
    const id = normalizeModelId(raw)
    if (!id || seen.has(id)) continue
    seen.add(id)
    if (out.length >= MAX_DISCOVERED_MODELS) break
    const model = { id }
    // 有些端点会给显示名，没有就留空由界面回落成 id
    const display = typeof entry === 'object' ? entry?.display_name ?? entry?.displayName : undefined
    if (typeof display === 'string' && display.trim() && display.trim() !== id) {
      model.name = display.trim()
    }
    const context =
      typeof entry === 'object'
        ? entry?.context_window ?? entry?.contextWindow ?? entry?.context_length ?? entry?.input_token_limit
        : undefined
    if (Number(context) > 0) model.contextWindow = Number(context)
    const maxOut =
      typeof entry === 'object'
        ? entry?.max_tokens ?? entry?.maxTokens ?? entry?.output_token_limit
        : undefined
    if (Number(maxOut) > 0) model.maxTokens = Number(maxOut)
    out.push(model)
  }
  return out
}

/**
 * 真正发起请求。失败一律抛错，由调用方转成用户能看懂的提示，
 * 不要静默返回空列表——那会让用户以为「这个供应商没有模型」。
 */
export async function discoverModels({ baseUrl, api, apiKey, fetchImpl = fetch }) {
  const endpoint = modelsEndpointFor(baseUrl, api)
  if (!endpoint) {
    throw new Error('baseUrl 需要以 http:// 或 https:// 开头')
  }
  const headers = { Accept: 'application/json' }
  const key = String(apiKey ?? '').trim()
  if (key) {
    if (api === 'anthropic-messages') {
      headers['x-api-key'] = key
      headers['anthropic-version'] = '2023-06-01'
    } else {
      headers.Authorization = `Bearer ${key}`
    }
  }
  let response
  try {
    response = await fetchImpl(endpoint, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS)
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`连不上 ${endpoint}：${message}`)
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error('鉴权失败，请检查 API Key 是否有权限读取模型列表')
  }
  if (!response.ok) {
    throw new Error(`模型列表接口返回 ${response.status} ${response.statusText || ''}`.trim())
  }
  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('模型列表不是合法的 JSON，可能这个端点不支持自动获取')
  }
  const models = normalizeDiscoveredModels(payload)
  if (models.length === 0) {
    throw new Error('接口没有返回任何模型，请手动填写模型 ID')
  }
  return { models, endpoint }
}
