export type ThemePresetId = 'default' | 'graphite' | 'ocean'

export interface ThemePreset {
  id: ThemePresetId
  name: string
  description: string
  light: { surface: string; sidebar: string; accent: string }
  dark: { surface: string; sidebar: string; accent: string }
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'default',
    name: '默认',
    description: '中性黑白，适合长时间阅读',
    light: { surface: '#ffffff', sidebar: '#f9fafb', accent: '#0f1115' },
    dark: { surface: '#151517', sidebar: '#1b1b1c', accent: '#ffffff' }
  },
  {
    id: 'graphite',
    name: '石墨',
    description: '暖灰底色，降低白色页面的刺激',
    light: { surface: '#f4f2ed', sidebar: '#ebe8e1', accent: '#3f3a34' },
    dark: { surface: '#1c1b19', sidebar: '#232220', accent: '#f0ebe3' }
  },
  {
    id: 'ocean',
    name: '海洋',
    description: '低饱和蓝灰，适合夜间使用',
    light: { surface: '#f5f8fb', sidebar: '#eaf0f6', accent: '#1e4f7a' },
    dark: { surface: '#11181f', sidebar: '#17212a', accent: '#9ec5e8' }
  }
]

export function themePreset(id: ThemePresetId | undefined): ThemePreset {
  return THEME_PRESETS.find((item) => item.id === id) ?? THEME_PRESETS[0]
}

/** Apply a preset by overriding only the surface tokens; borders and text keep the base scale. */
export function applyThemePreset(id: ThemePresetId): void {
  const preset = themePreset(id)
  const root = document.documentElement
  const dark = root.dataset.theme === 'dark'
  const palette = dark ? preset.dark : preset.light
  root.style.setProperty('--bg-base', palette.surface)
  root.style.setProperty('--bg-layer-1', palette.surface)
  root.style.setProperty('--sidebar-fill', palette.sidebar)
  root.style.setProperty('--accent', palette.accent)
  root.style.setProperty('--ink-button', palette.accent)
}

export function clearThemePreset(): void {
  const root = document.documentElement
  for (const token of ['--bg-base', '--bg-layer-1', '--sidebar-fill', '--accent', '--ink-button']) {
    root.style.removeProperty(token)
  }
}
