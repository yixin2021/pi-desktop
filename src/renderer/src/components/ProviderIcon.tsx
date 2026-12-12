import type { ReactElement } from 'react'
import { BRAND_LOGOS } from './brand-logos'

interface Brand {
  match: RegExp
  letter: string
  color: string
}

const BRANDS: Brand[] = [
  { match: /deepseek/i, letter: 'D', color: '#4d6bfe' },
  { match: /anthropic|claude/i, letter: 'A', color: '#d97757' },
  { match: /openai|gpt|o1|o3|o4/i, letter: 'O', color: '#10a37f' },
  { match: /google|gemini|gemma/i, letter: 'G', color: '#4285f4' },
  { match: /xai|grok|spacexsi/i, letter: 'X', color: '#111111' },
  { match: /moonshot|kimi/i, letter: 'K', color: '#7c3aed' },
  { match: /zhipu|glm|bigmodel|chatglm|z\.ai|\bzai\b/i, letter: 'Z', color: '#3859ff' },
  { match: /qwen|tongyi|dashscope/i, letter: 'Q', color: '#615ced' },
  { match: /doubao|bytedance|seed-?oss|volc/i, letter: 'B', color: '#325ab4' },
  { match: /hunyuan|tencent/i, letter: 'H', color: '#0a7cff' },
  { match: /ernie|wenxin|baidu/i, letter: 'E', color: '#2932e1' },
  { match: /minimax|abab/i, letter: 'M', color: '#ee4d38' },
  { match: /nvidia|nemotron/i, letter: 'N', color: '#76b900' },
  { match: /mistral|mixtral|codestral/i, letter: 'M', color: '#f59e0b' },
  { match: /ollama|llama/i, letter: 'L', color: '#3c3c3d' },
  { match: /magpie|local/i, letter: 'P', color: '#0f1115' },
  { match: /github/i, letter: 'G', color: '#24292f' },
  { match: /openrouter/i, letter: 'R', color: '#5b5f66' },
  { match: /radius/i, letter: 'R', color: '#4f6b7a' },
  { match: /groq/i, letter: 'G', color: '#f55036' },
  { match: /fireworks/i, letter: 'F', color: '#5019c5' },
  { match: /together/i, letter: 'T', color: '#ef2cc1' },
  { match: /azure/i, letter: 'A', color: '#0078d4' },
  { match: /baseten/i, letter: 'B', color: '#111827' },
  { match: /cerebras/i, letter: 'C', color: '#f15a29' },
  { match: /cloudflare/i, letter: 'C', color: '#f38020' },
  { match: /vercel/i, letter: 'V', color: '#111111' },
  { match: /typesafe/i, letter: 'T', color: '#2563eb' },
  { match: /xiaomi/i, letter: 'MI', color: '#ff6900' },
  { match: /opencode/i, letter: 'O', color: '#111111' },
  { match: /ant-?ling/i, letter: 'A', color: '#1677ff' }
]

/** 真实厂商 logo 的匹配顺序（先匹配到的优先） */
const LOGO_MATCHERS: Array<{ match: RegExp; logo: string }> = [
  { match: /deepseek/i, logo: 'deepseek' },
  { match: /anthropic|claude/i, logo: 'claude' },
  { match: /openai|gpt|o1|o3|o4/i, logo: 'openai' },
  { match: /google|gemini|gemma/i, logo: 'gemini' },
  { match: /xai|grok|spacexsi/i, logo: 'grok' },
  { match: /moonshot|kimi/i, logo: 'kimi' },
  { match: /zhipu|glm|bigmodel|chatglm|z\.ai/i, logo: 'zhipu' },
  { match: /qwen|tongyi|dashscope/i, logo: 'qwen' },
  { match: /hunyuan|tencent|\bhy\d/i, logo: 'hunyuan' },
  { match: /doubao/i, logo: 'doubao' },
  { match: /bytedance|seed-?oss|seed\s*2|seed-2/i, logo: 'bytedance' },
  { match: /baidu|ernie|wenxin/i, logo: 'baidu' },
  { match: /minimax|abab/i, logo: 'minimax' },
  { match: /nvidia|nemotron/i, logo: 'nvidia' },
  // Ollama 必须在 meta/llama 之前，否则 "ollama" 会被 llama 命中
  { match: /ollama/i, logo: 'ollama' },
  { match: /meta|llama/i, logo: 'meta' },
  { match: /mistral|mixtral|codestral|devstral|ministral/i, logo: 'mistral' },
  { match: /perplexity|sonar/i, logo: 'perplexity' },
  { match: /huggingface|hugging face/i, logo: 'huggingface' },
  { match: /cohere|command[- ]?[ar]/i, logo: 'cohere' },
  { match: /amazon|nova|aws|bedrock/i, logo: 'aws' },
  { match: /ibm|granite/i, logo: 'ibm' }
]

function haystack(provider: string, modelId?: string, modelName?: string): string {
  // provider 常是网关（magpie / openrouter），模型 id 才带真实厂商
  return `${modelId ?? ''} ${modelName ?? ''} ${provider}`
}

export function providerLogo(provider: string, modelId?: string, modelName?: string): string | null {
  const text = haystack(provider, modelId, modelName)
  for (const matcher of LOGO_MATCHERS) {
    if (matcher.match.test(text) && BRAND_LOGOS[matcher.logo]) return matcher.logo
  }
  return null
}

/** 未收录 logo 的厂商回退为品牌色字母 */
export function providerBrand(
  provider: string,
  modelId?: string,
  modelName?: string
): { letter: string; color: string } {
  const text = haystack(provider, modelId, modelName)
  for (const brand of BRANDS) {
    if (brand.match.test(text)) return { letter: brand.letter, color: brand.color }
  }
  const letter = (provider.trim()[0] ?? modelId?.trim()[0] ?? '?').toUpperCase()
  return { letter, color: '#61666b' }
}

export function ProviderIcon({
  provider,
  modelId,
  modelName,
  size = 14
}: {
  provider: string
  modelId?: string
  modelName?: string
  size?: number
}): ReactElement {
  const logoKey = providerLogo(provider, modelId, modelName)
  const logo = logoKey ? BRAND_LOGOS[logoKey] : undefined

  if (logo) {
    return (
      <span
        className="provider-logo"
        title={provider}
        style={{ width: size, height: size, color: logo.color }}
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill={logo.color ?? 'currentColor'}
          fillRule={logo.rule}
          aria-hidden="true"
        >
          {logo.paths.map((d, index) => (
            <path key={index} d={d} />
          ))}
        </svg>
      </span>
    )
  }

  const brand = providerBrand(provider, modelId, modelName)
  return (
    <span
      className="provider-icon"
      title={provider}
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size / 3.4),
        background: brand.color,
        fontSize: Math.round(size * 0.58)
      }}
    >
      {brand.letter}
    </span>
  )
}
