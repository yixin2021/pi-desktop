import { useEffect, useRef, useState, type ReactElement } from 'react'
import { useAppStore, type ThemeMode } from '../../store/app-store'
import { THEME_PRESETS } from '../../lib/theme-presets'
import { Icon } from '../Icon'

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string }> = [
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
  { id: 'system', label: '跟随系统' }
]

function SectionHead({ title, hint }: { title: string; hint?: string }): ReactElement {
  return (
    <div className="settings-section-head">
      <div>
        <h2>{title}</h2>
        {hint ? <p>{hint}</p> : null}
      </div>
    </div>
  )
}

/** 字体族选择：系统字体可能有近千个，下拉里带搜索框，只渲染前 200 条 */
function FontPicker({
  value,
  fallback,
  fonts,
  onChange
}: {
  value: string
  fallback: string
  fonts: string[]
  onChange: (family: string) => void
}): ReactElement {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const boxRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent): void => {
      if (boxRef.current?.contains(event.target as Node)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  const keyword = query.trim().toLowerCase()
  const matched = (keyword ? fonts.filter((font) => font.toLowerCase().includes(keyword)) : fonts).slice(0, 200)

  return (
    <div className="font-picker" ref={boxRef}>
      <button
        className={`font-trigger ${open ? 'is-open' : ''}`}
        type="button"
        title={value || fallback}
        onClick={() => setOpen(!open)}
      >
        <span
          className={`font-trigger-name ${value ? '' : 'is-default'}`}
          style={value ? { fontFamily: `"${value.replace(/"/g, '')}"` } : undefined}
        >
          {value || fallback}
        </span>
        <Icon name="chevron-down" size={11} />
      </button>
      {open ? (
        <div className="font-menu">
          <input
            className="font-search"
            placeholder="搜索字体"
            value={query}
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="font-list">
            <button
              className={`font-item ${value ? '' : 'is-active'}`}
              type="button"
              onClick={() => {
                onChange('')
                setOpen(false)
              }}
            >
              {fallback}
            </button>
            {matched.map((font) => (
              <button
                key={font}
                className={`font-item ${font === value ? 'is-active' : ''}`}
                type="button"
                style={{ fontFamily: `"${font.replace(/"/g, '')}"` }}
                onClick={() => {
                  onChange(font)
                  setOpen(false)
                }}
              >
                {font}
              </button>
            ))}
            {matched.length === 0 ? <div className="font-empty">没有匹配的字体</div> : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** 字号：10–28px，步进按钮比输入框好用 */
function SizeStepper({ value, onChange }: { value: number; onChange: (size: number) => void }): ReactElement {
  const [draft, setDraft] = useState(String(value))

  useEffect(() => {
    setDraft(String(value))
  }, [value])

  const commit = (next: number): void => {
    if (!Number.isFinite(next)) {
      setDraft(String(value))
      return
    }
    onChange(Math.round(Math.min(Math.max(next, 10), 28)))
  }

  return (
    <div className="size-stepper">
      <button type="button" disabled={value <= 10} onClick={() => commit(value - 1)}>
        −
      </button>
      <input
        value={draft}
        inputMode="numeric"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => commit(Number(draft))}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit(Number(draft))
        }}
      />
      <span className="size-unit">px</span>
      <button type="button" disabled={value >= 28} onClick={() => commit(value + 1)}>
        +
      </button>
    </div>
  )
}

/** 外观：主题、字体与侧栏列表样式，改完立即生效 */
export function AppearanceSettings(): ReactElement {
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
  const themePreset = useAppStore((state) => state.themePreset)
  const setThemePreset = useAppStore((state) => state.setThemePreset)
  const uiFontFamily = useAppStore((state) => state.uiFontFamily)
  const uiFontSize = useAppStore((state) => state.uiFontSize)
  const codeFontFamily = useAppStore((state) => state.codeFontFamily)
  const codeFontSize = useAppStore((state) => state.codeFontSize)
  const setUiFont = useAppStore((state) => state.setUiFont)
  const setCodeFont = useAppStore((state) => state.setCodeFont)
  const sidebarMode = useAppStore((state) => state.sidebarMode)
  const setSidebarMode = useAppStore((state) => state.setSidebarMode)
  const [fonts, setFonts] = useState<string[]>([])

  // 系统字体列表：主进程跑一次 fontconfig 就缓存住，这里只在打开设置时取
  useEffect(() => {
    void window.pi.listSystemFonts().then(setFonts).catch(() => setFonts([]))
  }, [])

  return (
    <>
      <SectionHead title="外观" hint="主题、字体与侧栏显示" />
      <div className="settings-list">
        <div className="settings-row">
          <div className="settings-row-main">
            <div className="settings-row-title">主题</div>
            <div className="settings-row-sub">浅色 / 深色 / 跟随系统</div>
          </div>
          <div className="segmented">
            {THEME_OPTIONS.map((option) => (
              <button
                key={option.id}
                className={theme === option.id ? 'is-active' : ''}
                type="button"
                onClick={() => setTheme(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="settings-row is-column">
          <div className="settings-row-main">
            <div className="settings-row-title">配色预设</div>
            <div className="settings-row-sub">只改变页面底色与强调色，排版和对比度保持不变</div>
          </div>
          <div className="theme-preset-grid">
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                className={`theme-preset-card ${themePreset === preset.id ? 'is-active' : ''}`}
                type="button"
                onClick={() => setThemePreset(preset.id)}
              >
                <span
                  className="theme-preset-swatch"
                  style={{
                    background: preset.light.surface,
                    borderColor: preset.light.accent
                  }}
                >
                  <span style={{ background: preset.light.sidebar }} />
                  <span style={{ background: preset.light.accent }} />
                </span>
                <span className="theme-preset-copy">
                  <span className="theme-preset-name">{preset.name}</span>
                  <span className="theme-preset-desc">{preset.description}</span>
                </span>
                {themePreset === preset.id ? <Icon name="check" size={13} /> : null}
              </button>
            ))}
          </div>
        </div>
        <div className="settings-row">
          <div className="settings-row-main">
            <div className="settings-row-title">页面字体</div>
            <div className="settings-row-sub">侧栏、对话、设置等全部界面文字</div>
          </div>
          <div className="font-controls">
            <FontPicker
              value={uiFontFamily}
              fallback="系统默认"
              fonts={fonts}
              onChange={(family) => setUiFont({ family })}
            />
            <SizeStepper value={uiFontSize} onChange={(size) => setUiFont({ size })} />
          </div>
        </div>
        <div className="settings-row">
          <div className="settings-row-main">
            <div className="settings-row-title">代码字体</div>
            <div className="settings-row-sub">代码块、行内代码等等宽文本</div>
          </div>
          <div className="font-controls">
            <FontPicker
              value={codeFontFamily}
              fallback="系统等宽字体"
              fonts={fonts}
              onChange={(family) => setCodeFont({ family })}
            />
            <SizeStepper value={codeFontSize} onChange={(size) => setCodeFont({ size })} />
          </div>
        </div>
        <div className="settings-row">
          <div className="settings-row-main">
            <div className="settings-row-title">侧栏会话列表</div>
            <div className="settings-row-sub">按项目分组，或把所有会话合并成一个列表</div>
          </div>
          <div className="segmented">
            <button
              className={sidebarMode === 'grouped' ? 'is-active' : ''}
              type="button"
              onClick={() => setSidebarMode('grouped')}
            >
              按项目
            </button>
            <button
              className={sidebarMode === 'flat' ? 'is-active' : ''}
              type="button"
              onClick={() => setSidebarMode('flat')}
            >
              合并
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
