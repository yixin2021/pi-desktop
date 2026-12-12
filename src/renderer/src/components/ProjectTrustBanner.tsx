import type { ReactElement } from 'react'
import { useAppStore } from '../store/app-store'
import { Icon } from './Icon'

/**
 * 项目里有 .pi 扩展 / 技能 / 包或 .agents/skills 时，先让用户明确是否信任。
 * 信任结果写入 pi 的 trust.json，之后重新加载会话时项目级资源才会生效。
 */
export function ProjectTrustBanner(): ReactElement | null {
  const trust = useAppStore((state) => state.projectTrust)
  const setTrust = useAppStore((state) => state.setProjectTrust)
  if (!trust || !trust.hasResources || trust.trusted) return null

  return (
    <div className="project-trust-banner">
      <Icon name="shield" size={14} />
      <div className="project-trust-banner-copy">
        {'这个项目包含 .pi 配置、扩展、技能或项目级包。信任后会加载并执行它们；不信任则只使用全局配置。'}
      </div>
      <div className="project-trust-banner-actions">
        <button className="settings-ghost" type="button" onClick={() => setTrust(false)}>
          保持不信任
        </button>
        <button className="settings-button" type="button" onClick={() => setTrust(true)}>
          信任并重新加载
        </button>
      </div>
    </div>
  )
}
