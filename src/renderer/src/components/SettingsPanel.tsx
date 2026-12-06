import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type {
  ArchivedSession,
  ChatMode,
  CompactStrategy,
  McpServerInfo,
  ModelInfo,
  ProviderInfo,
  SettingsSnapshot,
  UpdateState
} from '../../../shared/protocol'
import type { ThemeMode } from '../store/app-store'
import { mergeMarketPackages, PACKAGE_MARKET, type MarketPackage } from '../lib/marketplace'
import { PRESET_MODES, useAppStore, workspaceName } from '../store/app-store'
import { COMPACT_STRATEGIES } from '../lib/compact-strategies'
import { Icon } from './Icon'
import { ProviderIcon } from './ProviderIcon'
import { ToolChecklist } from './ToolChecklist'
import { PiLogo } from './PiLogo'
import { UpdateNotesDialog } from './UpdateNotesDialog'

type Tab =
  | 'general'
  | 'shortcuts'
  | 'modes'
  | 'models'
  | 'skills'
  | 'subagents'
  | 'plugin-manage'
  | 'plugin-market'
  | 'mcp'
  | 'context'
  | 'archive'
  | 'about'

const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'general', label: '通用', icon: 'gear' },
  { id: 'shortcuts', label: '快捷键', icon: 'command' },
  { id: 'modes', label: '模式', icon: 'mode' },
  { id: 'models', label: '模型', icon: 'cpu' },
  { id: 'skills', label: '技能', icon: 'book' },
  { id: 'subagents', label: '子代理', icon: 'users' },
  { id: 'mcp', label: 'MCP', icon: 'plug' },
  { id: 'context', label: '上下文', icon: 'database' },
  { id: 'archive', label: '归档', icon: 'archive' },
  { id: 'about', label: '关于', icon: 'info' }
]

const SUBAGENT_TOOL_OPTIONS = ['read', 'bash', 'edit', 'write', 'grep', 'find', 'ls']

const SUBAGENT_THINKING_OPTIONS = [
  { value: '', label: '跟随父会话' },
  { value: 'off', label: '不启用' },
  { value: 'minimal', label: '极简' },
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
  { value: 'xhigh', label: '极高' },
  { value: 'max', label: '最高' }
]

const THEME_OPTIONS: Array<{ id: ThemeMode; label: string }> = [
  { id: 'light', label: '浅色' },
  { id: 'dark', label: '深色' },
  { id: 'system', label: '跟随系统' }
]

function openPath(path?: string): void {
  if (path) void window.pi.openPath(path)
}

function shortPath(path: string): string {
  const parts = path.split(/[/\\]/).filter(Boolean)
  return parts.length <= 3 ? path : `…/${parts.slice(-2).join('/')}`
}

function SectionHead({ title, hint, action }: { title: string; hint?: string; action?: ReactElement }): ReactElement {
  return (
    <div className="settings-section-head">
      <div>
        <h2>{title}</h2>
        {hint ? <p>{hint}</p> : null}
      </div>
      {action}
    </div>
  )
}

function Empty({ icon, title, text }: { icon: string; title: string; text: string }): ReactElement {
  return (
    <div className="settings-empty">
      <Icon name={icon} size={18} />
      <div>
        <div className="settings-empty-title">{title}</div>
        <div className="settings-empty-text">{text}</div>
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

function ContextTab(): ReactElement {
  const compactSession = useAppStore((state) => state.compactSession)
  const [strategy, setStrategy] = useState<CompactStrategy>('balanced')
  const [redactSecrets, setRedactSecrets] = useState(true)
  const [pinned, setPinned] = useState<Array<{ id: string; label: string; text: string }>>([])
  const [label, setLabel] = useState('')
  const [text, setText] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')
  const [editText, setEditText] = useState('')

  useEffect(() => {
    void window.pi.getSettings().then((settings) => {
      setRedactSecrets(settings.compactRedactSecrets ?? true)
      setPinned(settings.pinnedContext ?? [])
    })
  }, [])

  const save = async (patch: {
    pinnedContext?: Array<{ id: string; label: string; text: string }>
    compactRedactSecrets?: boolean
  }): Promise<void> => {
    const settings = await window.pi.updateSettings(patch)
    setRedactSecrets(settings.compactRedactSecrets ?? true)
    setPinned(settings.pinnedContext ?? [])
  }

  const addPinned = async (): Promise<void> => {
    const trimmedLabel = label.trim()
    const trimmedText = text.trim()
    if (!trimmedLabel || !trimmedText) return
    await save({
      pinnedContext: [
        ...pinned,
        { id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, label: trimmedLabel, text: trimmedText }
      ].slice(0, 12)
    })
    setLabel('')
    setText('')
  }

  const startEdit = (item: { id: string; label: string; text: string }): void => {
    setEditingId(item.id)
    setEditLabel(item.label)
    setEditText(item.text)
  }

  const cancelEdit = (): void => {
    setEditingId(null)
    setEditLabel('')
    setEditText('')
  }

  const saveEdit = async (): Promise<void> => {
    const trimmedLabel = editLabel.trim()
    const trimmedText = editText.trim()
    if (!editingId || !trimmedLabel || !trimmedText) return
    await save({
      pinnedContext: pinned.map((entry) =>
        entry.id === editingId ? { ...entry, label: trimmedLabel, text: trimmedText } : entry
      )
    })
    cancelEdit()
  }

  return (
    <>
      <SectionHead title="上下文管理" hint="压缩策略、固定上下文与敏感信息过滤" />
      <div className="settings-list">
        <div className="settings-row is-column">
          <div className="settings-row-main">
            <div className="settings-row-title">压缩策略</div>
            <div className="settings-row-sub">手动压缩时按所选策略生成摘要</div>
          </div>
          <div className="context-strategy-grid">
            {COMPACT_STRATEGIES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`context-strategy ${strategy === item.id ? 'is-active' : ''}`}
                onClick={() => setStrategy(item.id)}
              >
                <i className="context-strategy-dot" />
                <strong>{item.label}</strong>
                <span>{item.hint}</span>
              </button>
            ))}
          </div>
          <div className="context-actions">
            <label className="settings-switch">
              <input
                type="checkbox"
                checked={redactSecrets}
                onChange={(event) => {
                  const checked = event.target.checked
                  setRedactSecrets(checked)
                  void save({ compactRedactSecrets: checked })
                }}
              />
              <span>摘要中过滤疑似密钥（apiKey、token、密码、私钥）</span>
            </label>
          </div>
          <div className="context-compact-row">
            <span className="context-hint">压缩会清除较早对话并写入摘要，当前会话立即可用</span>
            <button
              className="settings-button"
              type="button"
              onClick={() => compactSession({ strategy, redactSecrets })}
            >
              压缩当前会话
            </button>
          </div>
        </div>
        <div className="settings-row is-column">
          <div className="settings-row-main">
            <div className="settings-row-title">
              固定上下文
              <span className="settings-count">{pinned.length}/12</span>
            </div>
            <div className="settings-row-sub">每次压缩后重新附加到摘要要求中，适合放项目约束、接口约定等</div>
          </div>
          <div className="context-pin-list">
            {pinned.length === 0 ? (
              <div className="context-pin-empty">还没有固定上下文</div>
            ) : null}
            {pinned.map((item) => (
              <div className="context-pin" key={item.id}>
                {editingId === item.id ? (
                  <>
                    <div className="context-pin-edit">
                      <input
                        value={editLabel}
                        placeholder="名称，例如：项目约束"
                        autoFocus
                        onChange={(event) => setEditLabel(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') void saveEdit()
                          if (event.key === 'Escape') cancelEdit()
                        }}
                      />
                      <textarea
                        value={editText}
                        placeholder="需要固定保留的内容"
                        rows={3}
                        onChange={(event) => setEditText(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') cancelEdit()
                        }}
                      />
                      <div className="context-pin-edit-foot">
                        <span className="context-hint">保存后立即生效，下次压缩会使用新内容</span>
                        <div className="context-pin-edit-actions">
                          <button className="settings-ghost" type="button" onClick={cancelEdit}>
                            取消
                          </button>
                          <button
                            className={`settings-button ${editLabel.trim() && editText.trim() ? '' : 'is-disabled'}`}
                            type="button"
                            disabled={!editLabel.trim() || !editText.trim()}
                            onClick={() => void saveEdit()}
                          >
                            保存
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <strong>{item.label}</strong>
                      <span>{item.text}</span>
                    </div>
                    <div className="context-pin-actions">
                      <button className="settings-ghost" type="button" onClick={() => startEdit(item)}>
                        编辑
                      </button>
                      <button
                        className="settings-ghost"
                        type="button"
                        onClick={() => void save({ pinnedContext: pinned.filter((entry) => entry.id !== item.id) })}
                      >
                        删除
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
          <div className="context-pin-form">
            <div className="context-pin-fields">
              <input
                value={label}
                placeholder="名称，例如：项目约束"
                onChange={(event) => setLabel(event.target.value)}
              />
              <textarea
                value={text}
                placeholder="需要固定保留的内容"
                rows={3}
                onChange={(event) => setText(event.target.value)}
              />
            </div>
            <div className="context-pin-foot">
              <span className="context-hint">名称用于识别，内容会写进摘要要求</span>
              <button
                className={`settings-button ${label.trim() && text.trim() ? '' : 'is-disabled'}`}
                type="button"
                disabled={!label.trim() || !text.trim() || pinned.length >= 12}
                onClick={() => void addPinned()}
              >
                添加上下文
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

function GeneralTab({ snapshot }: { snapshot: SettingsSnapshot }): ReactElement {
  const locale = useAppStore((state) => state.locale)
  const setLocale = useAppStore((state) => state.setLocale)
  const notificationsEnabled = useAppStore((state) => state.notificationsEnabled)
  const setNotificationsEnabled = useAppStore((state) => state.setNotificationsEnabled)
  const fileOpener = useAppStore((state) => state.fileOpener)
  const setFileOpener = useAppStore((state) => state.setFileOpener)
  const [openers, setOpeners] = useState<Array<{ id: string; label: string; icon?: string }>>([])
  const [openerOpen, setOpenerOpen] = useState(false)
  const openerRef = useRef<HTMLDivElement | null>(null)

  // 编辑器列表由主进程按本机安装情况给出，只列真的能用的
  useEffect(() => {
    void window.pi.listOpeners().then(setOpeners).catch(() => setOpeners([]))
  }, [])

  // 点外面收起编辑器下拉
  useEffect(() => {
    if (!openerOpen) return
    const onDown = (event: MouseEvent): void => {
      if (openerRef.current?.contains(event.target as Node)) return
      setOpenerOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [openerOpen])

  return (
    <>
      <SectionHead title="通用" hint="语言、默认打开方式、主题与字体" />
      <div className="settings-list">
        <div className="settings-row">
          <div className="settings-row-main">
            <div className="settings-row-title">默认打开方式</div>
            <div className="settings-row-sub">在产物、文件面板里双击打开文件时用哪个应用</div>
          </div>
          <div className="opener-picker" ref={openerRef}>
            <button
              className={`opener-trigger ${openerOpen ? 'is-open' : ''}`}
              type="button"
              onClick={() => setOpenerOpen(!openerOpen)}
            >
              {(() => {
                const current = openers.find((item) => item.id === fileOpener)
                return (
                  <>
                    {current?.icon ? (
                      <img className="opener-icon" src={current.icon} alt="" />
                    ) : (
                      <span className="opener-icon is-fallback">
                        <Icon name="monitor" size={12} />
                      </span>
                    )}
                    <span className="opener-label">{current?.label ?? '系统默认'}</span>
                  </>
                )
              })()}
              <Icon name="chevron-down" size={11} />
            </button>
            {openerOpen ? (
              <div className="opener-menu">
                {openers.map((option) => (
                  <button
                    key={option.id}
                    className={`opener-item ${option.id === fileOpener ? 'is-active' : ''}`}
                    type="button"
                    onClick={() => {
                      setFileOpener(option.id)
                      setOpenerOpen(false)
                    }}
                  >
                    {option.icon ? (
                      <img className="opener-icon" src={option.icon} alt="" />
                    ) : (
                      <span className="opener-icon is-fallback">
                        <Icon name="monitor" size={12} />
                      </span>
                    )}
                    <span className="opener-label">{option.label}</span>
                    {option.id === fileOpener ? <Icon name="check" size={12} /> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div className="settings-row">
          <div className="settings-row-main">
            <div className="settings-row-title">语言</div>
            <div className="settings-row-sub">界面语言，默认英文</div>
          </div>
          <div className="segmented">
            <button
              className={locale === 'en' ? 'is-active' : ''}
              type="button"
              onClick={() => setLocale('en')}
            >
              English
            </button>
            <button
              className={locale === 'zh' ? 'is-active' : ''}
              type="button"
              onClick={() => setLocale('zh')}
            >
              中文
            </button>
          </div>
        </div>
        <div className="settings-row">
          <div className="settings-row-main">
            <div className="settings-row-title">消息通知</div>
            <div className="settings-row-sub">会话结束或等待审批时发送系统通知</div>
          </div>
          <button
            className={`switch ${notificationsEnabled ? 'is-on' : ''}`}
            type="button"
            aria-pressed={notificationsEnabled}
            onClick={() => setNotificationsEnabled(!notificationsEnabled)}
          >
            <span />
          </button>
        </div>
      </div>

    </>
  )
}

/** 外观：主题、字体与侧栏列表样式，改完立即生效 */
function AppearanceTab({ snapshot }: { snapshot: SettingsSnapshot }): ReactElement {
  const theme = useAppStore((state) => state.theme)
  const setTheme = useAppStore((state) => state.setTheme)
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

function ModesTab({ snapshot }: { snapshot: SettingsSnapshot }): ReactElement {
  const modes = useAppStore((state) => state.modes)
  const saveMode = useAppStore((state) => state.saveMode)
  const deleteMode = useAppStore((state) => state.deleteMode)
  const [editing, setEditing] = useState<ChatMode | null>(null)
  const [form, setForm] = useState({ name: '', description: '', tools: [] as string[] })

  const beginNew = (): void => {
    setEditing({ id: `mode-${Date.now()}`, name: '', tools: [] })
    setForm({ name: '', description: '', tools: [] })
  }

  const beginEdit = (mode: ChatMode): void => {
    setEditing(mode)
    setForm({ name: mode.name, description: mode.description ?? '', tools: [...mode.tools] })
  }

  const save = (): void => {
    if (!editing || !form.name.trim()) return
    saveMode({
      ...editing,
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      tools: form.tools
    })
    setEditing(null)
  }

  const isNewMode = !!editing && !modes.some((mode) => mode.id === editing.id)

  return (
    <>
      <SectionHead
        title="模式"
        hint="新建会话时可选的工作方式；内置模式不可修改"
        action={
          <button className="settings-ghost" type="button" onClick={beginNew}>
            新建模式
          </button>
        }
      />

      {editing ? (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEditing(null)
          }}
        >
          <div className="modal add-modal" role="dialog" aria-label={isNewMode ? '新建模式' : '编辑模式'}>
            <div className="modal-head">
              <span className="modal-title">{isNewMode ? '新建模式' : '编辑模式'}</span>
              <button className="icon-button" type="button" title="关闭" onClick={() => setEditing(null)}>
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="add-modal-body">
              <div className="settings-add-panel">
                <div className="settings-form-grid">
                  <input
                    className="settings-input"
                    placeholder="模式名称，如 审查"
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                  />
                  <input
                    className="settings-input"
                    placeholder="一句话描述（可选）"
                    value={form.description}
                    onChange={(event) => setForm({ ...form, description: event.target.value })}
                  />
                  <div className="settings-form-field is-wide">
                    <div className="mode-custom-head">
                      <span>工具（不选 = 全部）</span>
                      <span className="settings-toolbar-count">
                        {form.tools.length > 0 ? `${form.tools.length} 个` : '全部'}
                      </span>
                    </div>
                    <ToolChecklist
                      tools={snapshot.tools}
                      selected={form.tools}
                      onChange={(tools) => setForm({ ...form, tools })}
                    />
                  </div>
                </div>
                <div className="settings-form-footer">
                  <p className="settings-form-hint">新建会话时可选择这个模式</p>
                  <div className="settings-actions">
                    <button className="settings-ghost" type="button" onClick={() => setEditing(null)}>
                      取消
                    </button>
                    <button className="settings-button" type="button" disabled={!form.name.trim()} onClick={save}>
                      保存模式
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="settings-list">
        {modes.map((mode) => {
          const preset = PRESET_MODES.some((item) => item.id === mode.id)
          return (
            <div className="settings-row" key={mode.id}>
              <div className="settings-row-main">
                <div className="settings-row-title">
                  {mode.name}
                  <span className="tag">
                    {mode.auto
                      ? '按需启用'
                      : mode.all
                        ? '全部工具'
                        : mode.tools.length === 0
                          ? '不使用工具'
                          : `${mode.tools.length} 个工具`}
                  </span>
                  {preset ? <span className="tag">内置</span> : null}
                </div>
                <div className="settings-row-sub">{mode.description || '没有描述'}</div>
                <div className="settings-row-sub mode-tools-line">
                  {mode.auto
                    ? '工具：核心 4 个 + 按需搜索'
                    : mode.all
                      ? '工具：全部'
                      : mode.tools.length > 0
                        ? `工具：${mode.tools.join(' · ')}`
                        : '工具：无（仅聊天）'}
                </div>
              </div>
              {preset ? null : (
                <>
                  <button className="settings-ghost" type="button" onClick={() => beginEdit(mode)}>
                    编辑
                  </button>
                  <button
                    className="settings-ghost is-danger-text"
                    type="button"
                    onClick={() => deleteMode(mode.id)}
                  >
                    删除
                  </button>
                </>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}

function ModelsTab({ snapshot }: { snapshot: SettingsSnapshot }): ReactElement {
  const setDefaultModel = useAppStore((state) => state.setDefaultModel)
  const setModelEnabled = useAppStore((state) => state.setModelEnabled)
  const setProviderEnabled = useAppStore((state) => state.setProviderEnabled)
  const addModel = useAppStore((state) => state.addModel)
  const addProvider = useAppStore((state) => state.addProvider)
  const updateModel = useAppStore((state) => state.updateModel)
  const updateProvider = useAppStore((state) => state.updateProvider)
  const removeProvider = useAppStore((state) => state.removeProvider)
  const busy = useAppStore((state) => state.settingsBusy)
  const defaultModel = snapshot.defaultModel
  const [query, setQuery] = useState('')
  const [expandedProviders, setExpandedProviders] = useState<Record<string, boolean>>({})
  const [editingProvider, setEditingProvider] = useState<string | null>(null)
  const [providerForm, setProviderForm] = useState({ api: 'openai-completions', baseUrl: '', apiKey: '' })
  const [addingTo, setAddingTo] = useState<string | null>(null)
  const [modelForm, setModelForm] = useState({ id: '', name: '', contextWindow: '', maxTokens: '', reasoning: true })
  const [editModel, setEditModel] = useState<{
    provider: string
    id: string
    name: string
    contextWindow: string
    maxTokens: string
    reasoning: boolean
  } | null>(null)
  const [showNewProvider, setShowNewProvider] = useState(false)
  const [newProvider, setNewProvider] = useState({ id: '', api: 'openai-completions', baseUrl: '', apiKey: '' })
  const [newProviderModels, setNewProviderModels] = useState([
    { id: '', name: '', contextWindow: '', maxTokens: '', reasoning: true }
  ])

  const emptyModelForm = (): { id: string; name: string; contextWindow: string; maxTokens: string; reasoning: boolean } => ({
    id: '',
    name: '',
    contextWindow: '',
    maxTokens: '',
    reasoning: true
  })

  const providerModels = (providerId: string): ModelInfo[] =>
    snapshot.models.filter(
      (model) =>
        model.provider === providerId &&
        (!query.trim() ||
          `${model.name} ${model.id}`.toLowerCase().includes(query.trim().toLowerCase()))
    )

  const startEditProvider = (provider: ProviderInfo): void => {
    setEditingProvider(provider.id)
    setProviderForm({ api: provider.api, baseUrl: provider.baseUrl, apiKey: '' })
  }

  const saveProvider = (): void => {
    if (!editingProvider) return
    updateProvider(editingProvider, {
      api: providerForm.api.trim(),
      baseUrl: providerForm.baseUrl.trim(),
      ...(providerForm.apiKey.trim() ? { apiKey: providerForm.apiKey.trim() } : {})
    })
    setEditingProvider(null)
  }

  const saveModel = (providerId: string): void => {
    if (!modelForm.id.trim()) return
    const existing = snapshot.providers.find((item) => item.id === providerId && item.api !== 'sdk')
    addModel({
      provider: providerId,
      id: modelForm.id.trim(),
      name: modelForm.name.trim() || undefined,
      contextWindow: Number(modelForm.contextWindow) || undefined,
      maxTokens: Number(modelForm.maxTokens) || undefined,
      reasoning: modelForm.reasoning,
      ...(existing
        ? {}
        : { baseUrl: '', api: 'openai-completions' })
    })
    setModelForm({ id: '', name: '', contextWindow: '', maxTokens: '', reasoning: true })
    setAddingTo(null)
  }

  const createProvider = (): void => {
    const models = newProviderModels.filter((model) => model.id.trim())
    if (!newProvider.id.trim() || !newProvider.baseUrl.trim() || models.length === 0) return
    addProvider({
      provider: newProvider.id.trim(),
      baseUrl: newProvider.baseUrl.trim(),
      api: newProvider.api,
      apiKey: newProvider.apiKey.trim() || undefined,
      models: models.map((model) => ({
        id: model.id.trim(),
        name: model.name.trim() || undefined,
        contextWindow: Number(model.contextWindow) || undefined,
        maxTokens: Number(model.maxTokens) || undefined,
        reasoning: model.reasoning
      }))
    })
    setNewProvider({ id: '', api: 'openai-completions', baseUrl: '', apiKey: '' })
    setNewProviderModels([emptyModelForm()])
    setShowNewProvider(false)
  }

  return (
    <>
      <SectionHead
        title="供应商与模型"
        hint={`${snapshot.providers.length} 个供应商 · ${snapshot.models.length} 个模型 · 开关控制模型是否出现在选择器`}
        action={
          <div className="settings-actions">
            <button className="settings-ghost" type="button" onClick={() => setShowNewProvider(true)}>
              添加供应商
            </button>
            <button className="settings-ghost" type="button" onClick={() => openPath(snapshot.paths.models)}>
              打开 models.json
            </button>
          </div>
        }
      />

      {showNewProvider ? (
        <div className="modal-overlay" onMouseDown={(event) => event.target === event.currentTarget && setShowNewProvider(false)}>
          <div className="modal add-modal" role="dialog" aria-label="添加供应商">
            <div className="modal-head">
              <span className="modal-title">添加供应商</span>
              <button className="icon-button" type="button" title="关闭" onClick={() => setShowNewProvider(false)}>
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="add-modal-body">
              <div className="settings-add-panel">
                <div className="settings-form-grid">
                  <input className="settings-input" placeholder="provider，如 magpie" value={newProvider.id} onChange={(event) => setNewProvider({ ...newProvider, id: event.target.value })} />
                  <input className="settings-input is-wide" placeholder="baseUrl，如 https://api.example.com/v1" value={newProvider.baseUrl} onChange={(event) => setNewProvider({ ...newProvider, baseUrl: event.target.value })} />
                  <select className="settings-input is-select" value={newProvider.api} onChange={(event) => setNewProvider({ ...newProvider, api: event.target.value })}>
                    <option value="openai-completions">openai-completions</option>
                    <option value="openai-responses">openai-responses</option>
                    <option value="anthropic-messages">anthropic-messages</option>
                    <option value="google-generative-ai">google-generative-ai</option>
                  </select>
                  <input className="settings-input" placeholder="apiKey（可选）" value={newProvider.apiKey} onChange={(event) => setNewProvider({ ...newProvider, apiKey: event.target.value })} />
                  <div className="settings-form-divider">模型列表</div>
                  {newProviderModels.map((model, index) => (
                    <div className="provider-model-form" key={index}>
                      <div className="settings-form-grid">
                        <input className="settings-input" placeholder="模型 id，如 deepseek-v4" value={model.id} onChange={(event) => setNewProviderModels((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, id: event.target.value } : item))} />
                        <input className="settings-input" placeholder="显示名称（可选）" value={model.name} onChange={(event) => setNewProviderModels((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} />
                        <input className="settings-input" type="number" placeholder="上下文窗口（可选）" value={model.contextWindow} onChange={(event) => setNewProviderModels((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, contextWindow: event.target.value } : item))} />
                        <input className="settings-input" type="number" placeholder="最大输出（可选）" value={model.maxTokens} onChange={(event) => setNewProviderModels((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, maxTokens: event.target.value } : item))} />
                        <label className="settings-check">
                          <input type="checkbox" checked={model.reasoning} onChange={(event) => setNewProviderModels((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, reasoning: event.target.checked } : item))} />
                          推理模型
                        </label>
                      </div>
                      {newProviderModels.length > 1 ? (
                        <div className="provider-model-form-head">
                          <button
                            className="settings-ghost is-danger"
                            type="button"
                            onClick={() => setNewProviderModels((items) => items.filter((_, itemIndex) => itemIndex !== index))}
                          >
                            移除
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                  <button className="settings-ghost" type="button" onClick={() => setNewProviderModels((items) => [...items, emptyModelForm()])}>
                    添加模型
                  </button>
                </div>
                <div className="settings-form-footer">
                  <p className="settings-form-hint">供应商与所有模型会一起写入 models.json；新会话生效。</p>
                  <button className="settings-button" type="button" disabled={busy || !newProvider.id.trim() || !newProvider.baseUrl.trim() || !newProviderModels.some((model) => model.id.trim())} onClick={createProvider}>
                    {busy ? '添加中…' : '添加供应商'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {editModel ? (
        <div className="modal-overlay" onMouseDown={(event) => event.target === event.currentTarget && setEditModel(null)}>
          <div className="modal add-modal" role="dialog" aria-label="编辑模型">
            <div className="modal-head">
              <span className="modal-title">编辑模型</span>
              <button className="icon-button" type="button" title="关闭" onClick={() => setEditModel(null)}>
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="add-modal-body">
              <div className="settings-add-panel">
                <div className="settings-form-grid">
                  <input className="settings-input" placeholder="显示名称" value={editModel.name} onChange={(event) => setEditModel({ ...editModel, name: event.target.value })} />
                  <input className="settings-input" type="number" placeholder="上下文窗口" value={editModel.contextWindow} onChange={(event) => setEditModel({ ...editModel, contextWindow: event.target.value })} />
                  <input className="settings-input" type="number" placeholder="最大输出" value={editModel.maxTokens} onChange={(event) => setEditModel({ ...editModel, maxTokens: event.target.value })} />
                  <label className="settings-check">
                    <input type="checkbox" checked={editModel.reasoning} onChange={(event) => setEditModel({ ...editModel, reasoning: event.target.checked })} />
                    推理模型
                  </label>
                </div>
                <div className="settings-form-footer">
                  <p className="settings-form-hint mono">{editModel.provider}/{editModel.id}</p>
                  <div className="settings-actions">
                    <button className="settings-ghost" type="button" onClick={() => setEditModel(null)}>取消</button>
                    <button className="settings-button" type="button" disabled={busy} onClick={() => {
                      updateModel({
                        provider: editModel.provider,
                        id: editModel.id,
                        name: editModel.name,
                        contextWindow: Number(editModel.contextWindow) || undefined,
                        maxTokens: Number(editModel.maxTokens) || undefined,
                        reasoning: editModel.reasoning
                      })
                      setEditModel(null)
                    }}>保存</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {snapshot.models.length > 8 ? (
        <div className="settings-toolbar">
          <input className="settings-input is-search" placeholder="按模型名称 / id 过滤" value={query} onChange={(event) => setQuery(event.target.value)} />
          <span className="settings-toolbar-count">{snapshot.models.length}</span>
        </div>
      ) : null}

      <div className="provider-groups">
        {snapshot.providers.map((provider) => {
          const models = providerModels(provider.id)
          const collapsed = expandedProviders[provider.id] !== true
          const providerOn = provider.enabled !== 'off'
          return (
            <div className="provider-group" key={provider.id}>
              <div className="provider-group-head">
                <button
                  className="provider-collapse"
                  type="button"
                  title={collapsed ? '展开供应商' : '折叠供应商'}
                  aria-expanded={!collapsed}
                  onClick={() => setExpandedProviders((items) => ({ ...items, [provider.id]: collapsed }))}
                >
                  <Icon name={collapsed ? 'chevron-right' : 'chevron-down'} size={13} />
                </button>
                <div className="provider-group-main">
                  <div className="settings-row-title">
                    <ProviderIcon provider={provider.id} size={14} />
                    {provider.id}
                    {provider.auth ? <span className="tag is-accent">凭据已配置</span> : <span className="tag is-warn">未配置凭据</span>}
                    {provider.hasApiKey ? <span className="tag">models.json 密钥</span> : null}
                    {provider.enabled === 'partial' ? <span className="tag">部分模型启用</span> : null}
                  </div>
                  <div className="settings-row-sub mono">
                    {provider.api === 'sdk'
                      ? `SDK 内置 · ${models.length} 个模型`
                      : `${provider.api} · ${provider.baseUrl || '未设置 baseUrl'} · ${models.length} 个模型 · 其中 ${models.filter((model) => model.configured).length} 个来自 models.json`}
                  </div>
                  {editingProvider === provider.id ? (
                    <div className="settings-form-grid provider-form">
                      <input className="settings-input is-wide" placeholder="baseUrl" value={providerForm.baseUrl} onChange={(event) => setProviderForm({ ...providerForm, baseUrl: event.target.value })} />
                      <select className="settings-input is-select" value={providerForm.api} onChange={(event) => setProviderForm({ ...providerForm, api: event.target.value })}>
                        <option value="openai-completions">openai-completions</option>
                        <option value="openai-responses">openai-responses</option>
                        <option value="anthropic-messages">anthropic-messages</option>
                        <option value="google-generative-ai">google-generative-ai</option>
                      </select>
                      <input className="settings-input is-wide" placeholder="新 apiKey（留空保持不变）" value={providerForm.apiKey} onChange={(event) => setProviderForm({ ...providerForm, apiKey: event.target.value })} />
                    </div>
                  ) : null}
                </div>
                <div className="settings-actions">
                  <button
                    className={`switch ${providerOn ? 'is-on' : ''}`}
                    type="button"
                    title={providerOn ? '关闭该供应商下所有模型' : '启用该供应商下所有模型'}
                    aria-pressed={providerOn}
                    disabled={busy}
                    onClick={() => setProviderEnabled(provider.id, !providerOn)}
                  >
                    <span />
                  </button>
                  {editingProvider === provider.id ? (
                    <>
                      <button className="settings-ghost" type="button" onClick={() => setEditingProvider(null)}>取消</button>
                      <button className="settings-button" type="button" disabled={busy} onClick={saveProvider}>保存</button>
                    </>
                  ) : (
                    <>
                      {provider.api !== 'sdk' ? (
                        <button className="settings-ghost" type="button" onClick={() => setAddingTo(addingTo === provider.id ? null : provider.id)}>添加模型</button>
                      ) : null}
                      {provider.api !== 'sdk' ? <button className="settings-ghost" type="button" onClick={() => startEditProvider(provider)}>编辑</button> : null}
                      {provider.api !== 'sdk' ? (
                        <button
                          className="settings-ghost is-danger"
                          type="button"
                          disabled={busy || provider.modelCount > 0}
                          title={provider.modelCount > 0 ? '请先删除该供应商下的模型' : '删除供应商'}
                          onClick={() => removeProvider(provider.id)}
                        >
                          删除
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              </div>

              {!collapsed && addingTo === provider.id ? (
                <div className="provider-add-model">
                  <div className="settings-form-grid">
                    <input className="settings-input" placeholder="模型 id，如 deepseek-v4" value={modelForm.id} onChange={(event) => setModelForm({ ...modelForm, id: event.target.value })} />
                    <input className="settings-input" placeholder="显示名称（可选）" value={modelForm.name} onChange={(event) => setModelForm({ ...modelForm, name: event.target.value })} />
                    <input className="settings-input" type="number" placeholder="上下文窗口（可选）" value={modelForm.contextWindow} onChange={(event) => setModelForm({ ...modelForm, contextWindow: event.target.value })} />
                    <input className="settings-input" type="number" placeholder="最大输出（可选）" value={modelForm.maxTokens} onChange={(event) => setModelForm({ ...modelForm, maxTokens: event.target.value })} />
                    <label className="settings-check">
                      <input type="checkbox" checked={modelForm.reasoning} onChange={(event) => setModelForm({ ...modelForm, reasoning: event.target.checked })} />
                      推理模型
                    </label>
                  </div>
                  <div className="settings-actions">
                    <button className="settings-ghost" type="button" onClick={() => setAddingTo(null)}>取消</button>
                    <button className="settings-button" type="button" disabled={busy || !modelForm.id.trim()} onClick={() => saveModel(provider.id)}>保存模型</button>
                  </div>
                </div>
              ) : null}

              <div className={`settings-list provider-model-list ${collapsed ? 'is-collapsed' : ''}`}>
                {models.map((model) => {
                  const isDefault = defaultModel?.provider === model.provider && defaultModel?.modelId === model.id
                  const isCurrent = snapshot.currentModel?.provider === model.provider && snapshot.currentModel?.id === model.id
                  const isEnabled = model.enabled !== false
                  return (
                    <div className={`settings-row ${isEnabled ? '' : 'is-dimmed'}`} key={`${model.provider}/${model.id}`}>
                      <div className="settings-row-main">
                        <div className="settings-row-title">
                          {model.name || model.id}
                          {model.reasoning ? <span className="tag">推理</span> : null}
                          {model.configured ? <span className="tag">models.json</span> : <span className="tag">SDK 内置</span>}
                          {model.auth === false ? <span className="tag is-warn">未配置凭据</span> : null}
                          {isCurrent ? <span className="tag is-accent">当前会话</span> : null}
                          {isDefault ? <span className="tag is-accent">默认</span> : null}
                        </div>
                        <div className="settings-row-sub mono">
                          {model.id} · {model.contextWindow ? `${Math.round(model.contextWindow / 1000)}k 上下文` : '上下文未知'}
                        </div>
                      </div>
                      <button className="settings-ghost" type="button" onClick={() => setEditModel({ provider: model.provider, id: model.id, name: model.name || model.id, contextWindow: String(model.contextWindow || ''), maxTokens: String(model.maxTokens || ''), reasoning: !!model.reasoning })}>编辑</button>
                      <button
                        className={`icon-button model-default-button ${isDefault ? 'is-active' : ''}`}
                        type="button"
                        title={isDefault ? '当前默认模型' : '设为默认模型'}
                        aria-pressed={isDefault}
                        disabled={isDefault}
                        onClick={() => setDefaultModel(model)}
                      >
                        <Icon name="star" size={14} />
                      </button>
                      <button className={`switch ${isEnabled ? 'is-on' : ''}`} type="button" title={isEnabled ? '从模型选择器隐藏' : '在模型选择器中显示'} aria-pressed={isEnabled} onClick={() => setModelEnabled(model.provider, model.id, !isEnabled)}>
                        <span />
                      </button>
                    </div>
                  )
                })}
                {models.length === 0 ? <div className="session-sublist-empty">这个供应商下还没有模型</div> : null}
              </div>
            </div>
          )
        })}
        {snapshot.providers.length === 0 ? (
          <Empty icon="cpu" title="没有供应商" text="点击上方“添加供应商”，即可同时创建供应商和首个模型。" />
        ) : null}
      </div>
    </>
  )
}

function SkillsTab({ snapshot }: { snapshot: SettingsSnapshot }): ReactElement {
  const setSkillManual = useAppStore((state) => state.setSkillManual)
  const addSkill = useAppStore((state) => state.addSkill)
  const busy = useAppStore((state) => state.settingsBusy)
  const [form, setForm] = useState({ name: '', description: '', body: '' })
  const [showAdd, setShowAdd] = useState(false)
  const [source, setSource] = useState('')
  const installSkill = useAppStore((state) => state.installSkill)
  const [query, setQuery] = useState('')
  const shownSkills = snapshot.skills.filter((skill) => {
    if (!query.trim()) return true
    return `${skill.name} ${skill.description}`.toLowerCase().includes(query.trim().toLowerCase())
  })

  const submit = (): void => {
    if (!form.name.trim()) return
    addSkill({ name: form.name.trim(), description: form.description.trim(), body: form.body })
    setForm({ name: '', description: '', body: '' })
    setShowAdd(false)
  }

  return (
    <>
      <SectionHead
        title="技能"
        hint="开关 = 仅手动调用（不给模型自动调用）；改动重载会话后生效"
        action={
          <div className="settings-actions">
            <button className="settings-ghost" type="button" onClick={() => setShowAdd(true)}>
              添加技能
            </button>
            <button className="settings-ghost" type="button" onClick={() => openPath(snapshot.paths.agentDir)}>
              打开 agent 目录
            </button>
          </div>
        }
      />

      {showAdd ? (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowAdd(false)
          }}
        >
          <div className="modal add-modal" role="dialog" aria-label="添加技能">
            <div className="modal-head">
              <span className="modal-title">添加技能</span>
              <button className="icon-button" type="button" title="关闭" onClick={() => setShowAdd(false)}>
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="add-modal-body">
              <div className="settings-add-panel">
                <div className="settings-form-grid">
                  <input
                    className="settings-input"
                    placeholder="技能名称，如 deploy-check"
                    value={form.name}
                    onChange={(event) => setForm({ ...form, name: event.target.value })}
                  />
                  <input
                    className="settings-input is-wide"
                    placeholder="一句话描述（模型据此判断何时使用）"
                    value={form.description}
                    onChange={(event) => setForm({ ...form, description: event.target.value })}
                  />
                  <textarea
                    className="settings-textarea is-wide"
                    rows={5}
                    placeholder="技能正文（Markdown），例如步骤、命令与注意事项"
                    value={form.body}
                    onChange={(event) => setForm({ ...form, body: event.target.value })}
                  />
                </div>
                <div className="settings-form-footer">
                  <p className="settings-form-hint">
                    写入 ~/.pi/agent/skills/&lt;slug&gt;/SKILL.md；创建后自动重载会话。
                  </p>
                  <button
                    className="settings-button"
                    type="button"
                    disabled={busy || !form.name.trim()}
                    onClick={submit}
                  >
                    {busy ? '创建中…' : '创建技能'}
                  </button>
                </div>
                <div className="settings-source-row">
                  <input
                    className="settings-input"
                    placeholder="或从本地路径 / GitHub 安装（含 SKILL.md）"
                    value={source}
                    onChange={(event) => setSource(event.target.value)}
                  />
                  <button
                    className="settings-ghost"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      void window.pi.pickDirectory().then((dir) => {
                        if (dir) setSource(dir)
                      })
                    }}
                  >
                    选择目录…
                  </button>
                  <button
                    className="settings-button"
                    type="button"
                    disabled={busy || !source.trim()}
                    onClick={() => {
                      installSkill(source.trim())
                      setSource('')
                    }}
                  >
                    {busy ? '安装中…' : '安装'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {snapshot.skills.length > 8 ? (
        <div className="settings-toolbar">
          <input
            className="settings-input is-search"
            placeholder="按名称 / 描述过滤"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <span className="settings-toolbar-count">
            {shownSkills.length} / {snapshot.skills.length}
          </span>
        </div>
      ) : null}

      <div className="settings-list">
        {shownSkills.map((skill) => (
          <div className="settings-row" key={skill.path}>
            <div className="settings-row-main">
              <div className="settings-row-title">
                {skill.name}
                {skill.disableModelInvocation ? <span className="tag is-warn">仅手动</span> : null}
              </div>
              <div className="settings-row-sub">{skill.description || '没有描述'}</div>
              <div className="settings-row-path mono">{shortPath(skill.path)}</div>
            </div>
            <button className="settings-ghost" type="button" onClick={() => openPath(skill.path)}>
              打开
            </button>
            <button
              className={`switch ${skill.disableModelInvocation ? '' : 'is-on'}`}
              type="button"
              title={skill.disableModelInvocation ? '恢复模型可自动调用' : '设为仅手动调用'}
              aria-pressed={!skill.disableModelInvocation}
              onClick={() => setSkillManual(skill.path, !skill.disableModelInvocation)}
            >
              <span />
            </button>
          </div>
        ))}
        {snapshot.skills.length === 0 ? (
          <Empty
            icon="book"
            title="还没有技能"
            text="用上方表单创建，或把技能目录放到 ~/.pi/agent/skills 或项目的 .pi/skills 下。"
          />
        ) : null}
      </div>
      {snapshot.skillDiagnostics.length > 0 ? (
        <div className="settings-warnings">
          {snapshot.skillDiagnostics.map((item, index) => (
            <div key={index}>{item}</div>
          ))}
        </div>
      ) : null}
    </>
  )
}

function SubagentsTab({ snapshot }: { snapshot: SettingsSnapshot }): ReactElement {
  const reloadSession = useAppStore((state) => state.reloadSession)
  const setSubagentSettings = useAppStore((state) => state.setSubagentSettings)
  const setSubagentEnabled = useAppStore((state) => state.setSubagentEnabled)
  const addSubagent = useAppStore((state) => state.addSubagent)
  const busy = useAppStore((state) => state.settingsBusy)
  const subagents = snapshot.subagents
  const [showAdd, setShowAdd] = useState(false)
  const emptyForm = {
    name: '',
    displayName: '',
    description: '',
    tools: ['read', 'grep', 'find', 'ls'] as string[],
    auto: true,
    loadSkills: false,
    loadExtensions: false,
    mcp: false,
    codemode: 'off' as 'off' | 'inherit' | 'on',
    model: '',
    thinking: '',
    maxTurns: '',
    inheritContext: false,
    runInBackground: false,
    prompt: ''
  }
  const [form, setForm] = useState(emptyForm)

  const toggleTool = (tool: string): void => {
    setForm((prev) => ({
      ...prev,
      tools: prev.tools.includes(tool)
        ? prev.tools.filter((item) => item !== tool)
        : [...prev.tools, tool]
    }))
  }

  const submit = (): void => {
    if (!form.name.trim()) return
    addSubagent({
      name: form.name.trim(),
      displayName: form.displayName.trim() || undefined,
      description: form.description.trim() || undefined,
      tools: form.tools,
      auto: form.auto,
      loadSkills: form.loadSkills,
      loadExtensions: form.loadExtensions,
      mcp: form.mcp,
      codemode: form.codemode,
      model: form.model.trim() || undefined,
      thinking: form.thinking || undefined,
      maxTurns: Number(form.maxTurns) > 0 ? Number(form.maxTurns) : undefined,
      inheritContext: form.inheritContext,
      runInBackground: form.runInBackground,
      prompt: form.prompt.trim() || undefined
    })
    setForm(emptyForm)
    setShowAdd(false)
  }

  return (
    <>
      <SectionHead
        title="子代理"
        hint="子代理的运行设置与配置；具体工具由内置运行时或扩展提供"
        action={
          <div className="settings-actions">
            <button className="settings-ghost" type="button" onClick={() => setShowAdd(true)}>
              添加子代理
            </button>
            <button className="settings-ghost" type="button" onClick={reloadSession}>
              重载会话
            </button>
          </div>
        }
      />

      {showAdd ? (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowAdd(false)
          }}
        >
          <div className="modal add-modal" role="dialog" aria-label="添加子代理">
            <div className="modal-head">
              <span className="modal-title">添加子代理</span>
              <button className="icon-button" type="button" title="关闭" onClick={() => setShowAdd(false)}>
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="add-modal-body">
              <div className="settings-add-panel subagent-form">
          <div className="settings-form-grid">
            <input
              className="settings-input"
              placeholder="名称（slug），如 reviewer"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
            <input
              className="settings-input"
              placeholder="显示名（可选）"
              value={form.displayName}
              onChange={(event) => setForm({ ...form, displayName: event.target.value })}
            />
            <input
              className="settings-input is-wide"
              placeholder="一句话描述（模型据此选择子代理）"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </div>

          <div className="subagent-section">
            <div className="subagent-label">系统指令</div>
            <textarea
              className="settings-textarea is-wide"
              rows={5}
              placeholder="Work autonomously on the delegated task. Keep the final answer concise and include important files, decisions, and remaining risks."
              value={form.prompt}
              onChange={(event) => setForm({ ...form, prompt: event.target.value })}
            />
          </div>

          <div className="subagent-section">
            <div className="subagent-label">工具模式</div>
            <div className="subagent-options">
              <label className="subagent-option">
                <input
                  className="subagent-checkbox"
                  type="radio"
                  name="subagent-tool-mode"
                  checked={form.auto}
                  onChange={() => setForm({ ...form, auto: true })}
                />
                <span>自动（内置工具 + 按需搜索）</span>
              </label>
              <label className="subagent-option">
                <input
                  className="subagent-checkbox"
                  type="radio"
                  name="subagent-tool-mode"
                  checked={!form.auto}
                  onChange={() => setForm({ ...form, auto: false })}
                />
                <span>手动选择</span>
              </label>
            </div>
            {form.auto ? (
              <div className="settings-row-sub">
                自动挂载内置工具（read、bash、edit、write、grep、find、ls），扩展工具由子代理用 find_tools 搜索、use_tools 激活，不用手动勾选。
              </div>
            ) : null}
          </div>

          {form.auto ? null : (
            <div className="subagent-section">
              <div className="subagent-label">工具</div>
              <div className="subagent-options">
                {SUBAGENT_TOOL_OPTIONS.map((tool) => (
                  <label className="subagent-option" key={tool}>
                    <input
                      className="subagent-checkbox"
                      type="checkbox"
                      checked={form.tools.includes(tool)}
                      onChange={() => toggleTool(tool)}
                    />
                    <span className="mono">{tool}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="subagent-section">
            <div className="subagent-label">资源</div>
            <div className="subagent-options">
              <label className="subagent-option">
                <input
                  className="subagent-checkbox"
                  type="checkbox"
                  checked={form.loadSkills}
                  onChange={(event) => setForm({ ...form, loadSkills: event.target.checked })}
                />
                <span>加载技能</span>
              </label>
              <label className="subagent-option">
                <input
                  className="subagent-checkbox"
                  type="checkbox"
                  checked={form.loadExtensions}
                  onChange={(event) => setForm({ ...form, loadExtensions: event.target.checked })}
                />
                <span>加载扩展</span>
              </label>
              <label className="subagent-option">
                <input
                  className="subagent-checkbox"
                  type="checkbox"
                  checked={form.mcp}
                  onChange={(event) => setForm({ ...form, mcp: event.target.checked })}
                />
                <span>连接 MCP 服务器</span>
              </label>
            </div>
          </div>

          <div className="subagent-section">
            <div className="subagent-label">代码模式</div>
            <select
              className="settings-input subagent-select"
              value={form.codemode}
              onChange={(event) =>
                setForm({ ...form, codemode: event.target.value as 'off' | 'inherit' | 'on' })
              }
            >
              <option value="off">禁用</option>
              <option value="inherit">跟随父会话</option>
              <option value="on">启用</option>
            </select>
            <p className="settings-form-hint">
              「跟随父会话」沿用父会话当前的代码模式启用状态。代码模式内的工具权限仍取自此配置的工具列表；更改对之后新建的子代理生效。
            </p>
          </div>

          <div className="subagent-grid3">
            <label className="subagent-field">
              <span className="subagent-label">指定模型</span>
              <input
                className="settings-input"
                placeholder="provider/model（留空跟随父会话）"
                value={form.model}
                onChange={(event) => setForm({ ...form, model: event.target.value })}
              />
            </label>
            <label className="subagent-field">
              <span className="subagent-label">思考级别</span>
              <select
                className="settings-input subagent-select"
                value={form.thinking}
                onChange={(event) => setForm({ ...form, thinking: event.target.value })}
              >
                {SUBAGENT_THINKING_OPTIONS.map((option) => (
                  <option key={option.value || 'inherit'} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="subagent-field">
              <span className="subagent-label">最大轮次</span>
              <input
                className="settings-input"
                type="number"
                min={1}
                placeholder="不限"
                value={form.maxTurns}
                onChange={(event) => setForm({ ...form, maxTurns: event.target.value })}
              />
            </label>
          </div>

          <div className="subagent-options subagent-toggles">
            <label className="subagent-option">
              <input
                className="subagent-checkbox"
                type="checkbox"
                checked={form.inheritContext}
                onChange={(event) => setForm({ ...form, inheritContext: event.target.checked })}
              />
              <span>继承父会话上下文</span>
            </label>
            <label className="subagent-option">
              <input
                className="subagent-checkbox"
                type="checkbox"
                checked={form.runInBackground}
                onChange={(event) => setForm({ ...form, runInBackground: event.target.checked })}
              />
              <span>默认在后台运行</span>
            </label>
          </div>

          <div className="settings-form-footer">
            <p className="settings-form-hint">
              写入 ~/.pi/agent/agents/&lt;name&gt;.md；同名配置不会被覆盖。
            </p>
            <button className="settings-button" type="button" disabled={busy || !form.name.trim()} onClick={submit}>
              {busy ? '创建中…' : '创建子代理'}
            </button>
          </div>
        </div>
            </div>
          </div>
        </div>
      ) : null}
      <div className="settings-subhead">运行设置</div>
      <div className="settings-list">
        <div className="settings-row">
          <div className="settings-row-main">
            <div className="settings-row-title">启用内置子代理</div>
            <div className="settings-row-sub">关闭后不再加载内置子代理运行时</div>
          </div>
          <button
            className={`switch ${subagents.enabled ? 'is-on' : ''}`}
            type="button"
            aria-pressed={subagents.enabled}
            onClick={() => setSubagentSettings({ enabled: !subagents.enabled })}
          >
            <span />
          </button>
        </div>
        <div className="settings-row">
          <div className="settings-row-main">
            <div className="settings-row-title">并发上限</div>
            <div className="settings-row-sub">1–32，默认 10</div>
          </div>
          <input
            key={subagents.maxConcurrent}
            className="settings-input is-number"
            type="number"
            min={1}
            max={32}
            defaultValue={subagents.maxConcurrent}
            onBlur={(event) => {
              const value = Number(event.target.value)
              if (Number.isFinite(value) && value !== subagents.maxConcurrent) {
                setSubagentSettings({ maxConcurrent: value })
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
          />
        </div>
      </div>

      <div className="settings-subhead">配置文件 · {subagents.profiles.length}</div>
      <div className="settings-list">
        {subagents.profiles.map((profile) => (
          <div className={`settings-row ${profile.enabled ? '' : 'is-dimmed'}`} key={profile.path}>
            <div className="settings-row-main">
              <div className="settings-row-title">
                {profile.displayName || profile.name}
                {profile.displayName && profile.displayName !== profile.name ? (
                  <span className="tag mono">{profile.name}</span>
                ) : null}
                <span className="tag">{profile.scope === 'project' ? '项目' : '全局'}</span>
                {profile.auto ? <span className="tag">自动</span> : null}
                {profile.model ? <span className="tag mono">{profile.model}</span> : null}
              </div>
              <div className="settings-row-sub">{profile.description || '没有描述'}</div>
              <div className="settings-row-meta">
                <span>
                  <span className="meta-label">工具</span>{' '}
                  {profile.auto
                    ? '内置工具 + 按需搜索'
                    : profile.tools.length > 0
                      ? profile.tools.join(', ')
                      : '无'}
                </span>
                {profile.loadSkills ? <span>技能</span> : null}
                {profile.loadExtensions ? <span>扩展</span> : null}
                {profile.mcp ? <span>MCP</span> : null}
                {profile.codemode !== 'off' ? (
                  <span>
                    <span className="meta-label">代码模式</span>{' '}
                    {profile.codemode === 'inherit' ? '跟随父会话' : '启用'}
                  </span>
                ) : null}
                {profile.thinking ? (
                  <span>
                    <span className="meta-label">思考</span> {profile.thinking}
                  </span>
                ) : null}
                {profile.maxTurns ? (
                  <span>
                    <span className="meta-label">轮次</span> {profile.maxTurns}
                  </span>
                ) : null}
              </div>
              <div className="settings-row-path mono">{shortPath(profile.path)}</div>
            </div>
            <button className="settings-ghost" type="button" onClick={() => openPath(profile.path)}>
              打开
            </button>
            <button
              className={`switch ${profile.enabled ? 'is-on' : ''}`}
              type="button"
              aria-pressed={profile.enabled}
              onClick={() => setSubagentEnabled(profile.path, !profile.enabled)}
            >
              <span />
            </button>
          </div>
        ))}
        {subagents.profiles.length === 0 ? (
          <Empty
            icon="users"
            title="还没有子代理配置"
            text="在 ~/.pi/agent/agents 或项目的 .agents/agents 下放一个带 frontmatter 的 .md 配置。"
          />
        ) : null}
      </div>

      <div className="settings-subhead">当前可用工具 · {snapshot.subagentTools.length}</div>
      <div className="settings-list">
        {snapshot.subagentTools.map((tool) => (
          <div className="settings-row" key={tool.name}>
            <div className="settings-row-main">
              <div className="settings-row-title mono">{tool.name}</div>
              <div className="settings-row-sub">{tool.description || '没有描述'}</div>
            </div>
          </div>
        ))}
        {snapshot.subagentTools.length === 0 ? (
          <div className="settings-muted">
            当前会话没有 agent 类工具。安装提供 subagent 工具的扩展后，重载会话即可使用。
          </div>
        ) : null}
      </div>
    </>
  )
}

function PackageRow({ source }: { source: string }): ReactElement {
  const removePackage = useAppStore((state) => state.removePackage)
  const busy = useAppStore((state) => state.settingsBusy)
  const removing = useAppStore((state) => state.removingSource === source)
  const [confirming, setConfirming] = useState(false)
  const known = PACKAGE_MARKET.find((pkg) => pkg.source === source)
  const installed = useAppStore((state) => state.settings?.packages.find((pkg) => pkg.source === source))
  const update = useAppStore((state) => state.packageUpdates.find((item) => item.source === source))
  const updating = useAppStore((state) => state.updatingPackage === source)
  const setPackageEnabled = useAppStore((state) => state.setPackageEnabled)
  const updatePackage = useAppStore((state) => state.updatePackage)
  const enabled = installed?.enabled ?? true

  return (
    <div className="settings-row">
      <div className="settings-row-main">
        <div className="settings-row-title mono">{source}</div>
        <div className="settings-row-sub">
          {known ? known.description : '来自外部源，未收录在精选插件市场'}
        </div>
        {update ? <div className="settings-row-sub is-warn">发现新版本，可手动更新</div> : null}
      </div>
      <div className="settings-actions">
        <button
          className={`switch ${enabled ? 'is-on' : ''}`}
          type="button"
          title={enabled ? '禁用插件' : '启用插件'}
          aria-label={enabled ? '禁用插件' : '启用插件'}
          disabled={busy}
          onClick={() => setPackageEnabled(source, !enabled)}
        >
          <span />
        </button>
        {update ? (
          <button
            className="settings-button"
            type="button"
            disabled={busy}
            onClick={() => updatePackage(source)}
          >
            {updating ? (
              <>
                <span className="spinner" />
                更新中…
              </>
            ) : (
              '更新'
            )}
          </button>
        ) : null}
      </div>
        {confirming ? (
          <div className="settings-actions">
            <button className="settings-ghost" type="button" onClick={() => setConfirming(false)}>
              取消
            </button>
            <button
              className="settings-button is-danger"
              type="button"
              disabled={busy}
              onClick={() => {
                removePackage(source)
                setConfirming(false)
              }}
            >
              {removing ? (
                <>
                  <span className="spinner" />
                  移除中…
                </>
              ) : (
                '确认移除'
              )}
            </button>
          </div>
        ) : (
          <button className="settings-ghost" type="button" disabled={busy} onClick={() => setConfirming(true)}>
            移除
          </button>
        )}
    </div>
  )
}

function MarketCard({ pkg }: { pkg: MarketPackage }): ReactElement {
  const installPackage = useAppStore((state) => state.installPackage)
  const removePackage = useAppStore((state) => state.removePackage)
  const busy = useAppStore((state) => state.settingsBusy)
  const installingSource = useAppStore((state) => state.installingSource)
  const removingSource = useAppStore((state) => state.removingSource)
  const installed = useAppStore((state) => state.settings?.packages.some((item) => item.source === pkg.source) ?? false)
  const [confirming, setConfirming] = useState(false)
  const removing = removingSource === pkg.source

  return (
    <div className="market-card">
      <div className="market-card-head">
        <span className="market-name mono">{pkg.name}</span>
        {pkg.featured ? <span className="tag is-accent">推荐</span> : null}
      </div>
      <p className="market-desc">{pkg.description}</p>
      <div className="market-foot">
        <span className="market-tags">{pkg.tags.join(' · ')}</span>
        {installed ? (
          confirming || removing ? (
            <div className="settings-actions">
              {removing ? (
                <span className="settings-busy">
                  <span className="spinner" />
                  卸载中…
                </span>
              ) : (
                <>
                  <button className="settings-ghost" type="button" onClick={() => setConfirming(false)}>
                    取消
                  </button>
                  <button
                    className="settings-button is-danger"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      removePackage(pkg.source)
                      setConfirming(false)
                    }}
                  >
                    确认卸载
                  </button>
                </>
              )}
            </div>
          ) : (
            <button
              className="settings-ghost market-remove"
              type="button"
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              卸载
            </button>
          )
        ) : (
          <button
            className="settings-button"
            type="button"
            disabled={busy}
            onClick={() => installPackage(pkg.source)}
          >
            {installingSource === pkg.source ? (
              <>
                <span className="spinner" />
                安装中…
              </>
            ) : (
              '安装'
            )}
          </button>
        )}
      </div>
    </div>
  )
}

/** 插件管理：安装/移除 package、查看已加载扩展 */
function PluginManageTab({ snapshot }: { snapshot: SettingsSnapshot }): ReactElement {
  const reloadSession = useAppStore((state) => state.reloadSession)
  const installPackage = useAppStore((state) => state.installPackage)
  const busy = useAppStore((state) => state.settingsBusy)
  const installingSource = useAppStore((state) => state.installingSource)
  const packageUpdateError = useAppStore((state) => state.packageUpdateError)
  const checkingPackageUpdates = useAppStore((state) => state.checkingPackageUpdates)
  const checkPackageUpdates = useAppStore((state) => state.checkPackageUpdates)
  const settingsError = useAppStore((state) => state.settingsError)
  const [source, setSource] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onDown = (event: MouseEvent): void => {
      if (menuRef.current?.contains(event.target as Node)) return
      setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [menuOpen])

  const submit = (): void => {
    const value = source.trim()
    if (!value) return
    setSubmitted(value)
    installPackage(value)
    setSource('')
  }

  return (
    <>
      <SectionHead
        title="插件与扩展"
        hint="安装或移除 pi package，重载会话后生效"
        action={
          <div className="settings-actions">
            <div className="settings-menu-wrap" ref={menuRef}>
              <button
                className={`settings-ghost is-icon ${menuOpen ? 'is-open' : ''}`}
                type="button"
                title="更多操作"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                <Icon name="more" size={15} />
              </button>
              {menuOpen ? (
                <div className="settings-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false)
                      openPath(snapshot.paths.extensions)
                    }}
                  >
                    <Icon name="folder" size={13} />
                    扩展目录
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false)
                      openPath(snapshot.paths.packages)
                    }}
                  >
                    <Icon name="folder" size={13} />
                    插件目录
                  </button>
                  <div className="settings-menu-sep" />
                  <button
                    type="button"
                    role="menuitem"
                    disabled={busy || checkingPackageUpdates}
                    onClick={() => {
                      setMenuOpen(false)
                      checkPackageUpdates()
                    }}
                  >
                    <Icon name="refresh" size={13} />
                    检查插件更新
                  </button>
                </div>
              ) : null}
            </div>
            <button className="settings-ghost" type="button" onClick={reloadSession}>
              重载会话
            </button>
          </div>
        }
      />

      <div className="settings-form">
        <input
          className="settings-input"
          placeholder="npm:pi-xxx 或 git:https://github.com/owner/repo"
          value={source}
          onChange={(event) => setSource(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') submit()
          }}
        />
        <button className="settings-button" type="button" disabled={busy || !source.trim()} onClick={submit}>
          {installingSource && installingSource === submitted ? (
            <>
              <span className="spinner" />
              安装中…
            </>
          ) : (
            '安装'
          )}
        </button>
      </div>
      {settingsError ? (
        <div className="settings-error" title={settingsError}>
          {settingsError}
        </div>
      ) : null}

      {checkingPackageUpdates ? (
        <div className="settings-muted is-inline">
          <span className="spinner" />
          正在检查插件更新…
        </div>
      ) : null}
      {packageUpdateError ? <div className="settings-error">{packageUpdateError}</div> : null}

      <div className="settings-subhead">已安装的包</div>
      <div className="settings-list">
        {snapshot.packages.map((pkg) => (
          <PackageRow key={pkg.source} source={pkg.source} />
        ))}
        {snapshot.packages.length === 0 ? <div className="settings-muted">没有配置 packages</div> : null}
      </div>

      <div className="settings-subhead">已加载的扩展 · {snapshot.extensions.length}</div>
      <div className="settings-list">
        {snapshot.extensions.map((extension) => (
          <div className="settings-row" key={extension.path}>
            <div className="settings-row-main">
              <div className="settings-row-title mono">{shortPath(extension.path)}</div>
              <div className="settings-row-sub is-clamp">
                {extension.description ?? '未注册工具，提供命令、快捷键或事件钩子'}
              </div>
              <div className="settings-row-sub">
                {extension.tools.length} 个工具
                {extension.commands.length > 0 ? ` · ${extension.commands.length} 个命令` : ''}
                {extension.hidden ? ' · 隐藏' : ''}
              </div>
              {extension.tools.length > 0 ? (
                <div className="settings-row-path mono">{extension.tools.join(', ')}</div>
              ) : null}
            </div>
          </div>
        ))}
        {snapshot.extensions.length === 0 ? <div className="settings-muted">没有加载到扩展</div> : null}
      </div>

      {snapshot.extensionErrors.length > 0 || snapshot.extensionWarnings.length > 0 ? (
        <div className="settings-warnings">
          {snapshot.extensionErrors.map((item, index) => (
            <div key={`e${index}`}>错误 · {item}</div>
          ))}
          {snapshot.extensionWarnings.map((item, index) => (
            <div key={`w${index}`}>警告 · {item}</div>
          ))}
        </div>
      ) : null}
    </>
  )
}

/** 插件市场：精选列表 + 搜索，只负责发现和安装 */
function PluginMarketTab(): ReactElement {
  const [query, setQuery] = useState('')
  const [remote, setRemote] = useState<MarketPackage[]>([])
  const [sync, setSync] = useState<{ loading: boolean; error?: string }>({ loading: true })

  const load = useCallback(async (force = false): Promise<void> => {
    setSync((prev) => ({ ...prev, loading: true, error: undefined }))
    try {
      const result = await window.pi.marketCatalog(force)
      setRemote(result.packages)
      setSync({ loading: false, error: result.error })
    } catch (error) {
      setSync({
        loading: false,
        error: error instanceof Error ? error.message : String(error)
      })
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const catalog = useMemo(() => mergeMarketPackages(PACKAGE_MARKET, remote), [remote])

  const market = catalog.filter((pkg) => {
    if (!query.trim()) return true
    const haystack = `${pkg.name} ${pkg.description} ${pkg.tags.join(' ')}`.toLowerCase()
    return haystack.includes(query.trim().toLowerCase())
  })

  return (
    <>
      <SectionHead
        title="插件市场"
        hint={`已收录 ${catalog.length} 个 pi package，一键安装；装好后到「插件管理」里查看和卸载`}
        action={
          <div className="settings-actions">
            <input
              className="settings-input is-search"
              placeholder="搜索插件 / 标签"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <button
              className="settings-ghost is-icon"
              type="button"
              title="刷新在线目录"
              disabled={sync.loading}
              onClick={() => void load(true)}
            >
              <Icon name="refresh" size={14} />
            </button>
          </div>
        }
      />

      {sync.loading ? <div className="settings-muted">正在同步 pi.dev 插件目录…</div> : null}
      {sync.error ? (
        <div className="settings-muted">在线目录同步失败，已使用内置精选：{sync.error}</div>
      ) : null}

      <div className="market-grid">
        {market.map((pkg) => (
          <MarketCard key={pkg.source} pkg={pkg} />
        ))}
        {market.length === 0 ? <div className="settings-muted">没有匹配的插件</div> : null}
      </div>
    </>
  )
}

function McpRow({ server }: { server: McpServerInfo }): ReactElement {
  const setMcpEnabled = useAppStore((state) => state.setMcpEnabled)
  const removeMcpServer = useAppStore((state) => state.removeMcpServer)
  const busy = useAppStore((state) => state.settingsBusy)
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="settings-row">
      <div className="settings-row-main">
        <div className="settings-row-title">
          {server.name}
          <span className="tag">{server.scope === 'project' ? '项目' : '全局'}</span>
          <span className="tag">{server.transport}</span>
          {server.toolCount > 0 ? <span className="tag">{server.toolCount} 个直出工具</span> : null}
        </div>
        {server.description ? <div className="settings-row-sub">{server.description}</div> : null}
        <div className="settings-row-path mono">{shortPath(server.source)}</div>
      </div>
      {confirming ? (
        <div className="settings-actions">
          <button className="settings-ghost" type="button" onClick={() => setConfirming(false)}>
            取消
          </button>
          <button
            className="settings-button is-danger"
            type="button"
            disabled={busy}
            onClick={() => {
              removeMcpServer(server.name, server.scope)
              setConfirming(false)
            }}
          >
            确认移除
          </button>
        </div>
      ) : (
        <button className="settings-ghost" type="button" disabled={busy} onClick={() => setConfirming(true)}>
          移除
        </button>
      )}
      <button
        className={`switch ${server.enabled ? 'is-on' : ''}`}
        type="button"
        aria-pressed={server.enabled}
        title={server.enabled ? '停用' : '启用'}
        onClick={() => setMcpEnabled(server.name, !server.enabled, server.scope)}
      >
        <span />
      </button>
    </div>
  )
}

const MCP_JSON_SAMPLE = `{
  "filesystem": {
    "command": "npx",
    "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]
  }
}`

const MCP_FORMATS: Array<{ label: string; value: string }> = [
  { label: 'URL', value: 'https://mcp.example.com/mcp' },
  { label: '命令行', value: 'npx -y @modelcontextprotocol/server-everything' },
  { label: 'pi mcp add', value: 'pi mcp add docs --url https://mcp.example.com/mcp' },
  {
    label: 'claude mcp add',
    value: 'claude mcp add --transport http docs https://mcp.example.com/mcp'
  },
  {
    label: 'claude mcp add-json',
    value: 'claude mcp add-json docs \'{"type":"http","url":"https://mcp.example.com/mcp"}\''
  },
  { label: 'codex mcp add', value: 'codex mcp add fetch -- uvx mcp-server-fetch' },
  {
    label: 'gemini mcp add',
    value: 'gemini mcp add --transport http docs https://mcp.example.com/mcp'
  },
  {
    label: 'code --add-mcp',
    value: 'code --add-mcp \'{"name":"fetch","command":"uvx","args":["mcp-server-fetch"]}\''
  },
  {
    label: 'mcpServers 配置（Claude / Cursor / Gemini）',
    value: '{"mcpServers":{"fetch":{"command":"uvx","args":["mcp-server-fetch"]}}}'
  },
  {
    label: 'VS Code 的 mcp.json',
    value: '{"servers":{"docs":{"type":"http","url":"https://mcp.example.com/mcp"}}}'
  },
  {
    label: 'Zed 设置',
    value: '{"context_servers":{"fetch":{"command":"uvx","args":["mcp-server-fetch"]}}}'
  },
  {
    label: 'opencode 配置',
    value: '{"mcp":{"docs":{"type":"remote","url":"https://mcp.example.com/mcp"}}}'
  },
  { label: '单个服务器的 JSON', value: '{"type":"http","url":"https://mcp.example.com/mcp"}' },
  {
    label: '按名称列出的服务器（JSON）',
    value: '{"fetch":{"command":"uvx","args":["mcp-server-fetch"]}}'
  }
]

function McpTab({ snapshot }: { snapshot: SettingsSnapshot }): ReactElement {
  const reloadSession = useAppStore((state) => state.reloadSession)
  const addMcpServer = useAppStore((state) => state.addMcpServer)
  const busy = useAppStore((state) => state.settingsBusy)
  const [scope, setScope] = useState<'global' | 'project'>('global')
  const [json, setJson] = useState(MCP_JSON_SAMPLE)
  const [name, setName] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const target = scope === 'project' ? snapshot.paths.mcpProject : snapshot.paths.mcp

  return (
    <>
      <SectionHead
        title="MCP"
        hint="支持 mcpServers / VS Code / Zed / opencode、单个服务器与 URL / 命令 / 各 CLI 命令；可选择全局或当前项目，重载会话后连接生效"
        action={
          <div className="settings-actions">
            <button className="settings-ghost" type="button" onClick={() => setShowAdd(true)}>
              添加服务
            </button>
            <button className="settings-ghost" type="button" onClick={() => openPath(snapshot.paths.mcp)}>
              全局配置
            </button>
            {snapshot.paths.mcpProject ? (
              <button
                className="settings-ghost"
                type="button"
                onClick={() => openPath(snapshot.paths.mcpProject)}
              >
                项目配置
              </button>
            ) : null}
            <button className="settings-ghost" type="button" onClick={reloadSession}>
              重载会话
            </button>
          </div>
        }
      />

      {showAdd ? (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowAdd(false)
          }}
        >
          <div className="modal add-modal" role="dialog" aria-label="添加 MCP 服务">
            <div className="modal-head">
              <span className="modal-title">添加 MCP 服务</span>
              <button className="icon-button" type="button" title="关闭" onClick={() => setShowAdd(false)}>
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="add-modal-body">
              <div className="settings-add-panel">
                <div className="settings-subhead market-head">
                  <span>服务范围</span>
                  <div className="segmented">
                    <button
                      className={scope === 'global' ? 'is-active' : ''}
                      type="button"
                      onClick={() => setScope('global')}
                    >
                      全局
                    </button>
                    <button
                      className={scope === 'project' ? 'is-active' : ''}
                      type="button"
                      onClick={() => setScope('project')}
                    >
                      项目
                    </button>
                  </div>
                </div>
                <input
                  className="settings-input is-wide"
                  placeholder="名称（可选：单服务器 JSON / URL / 命令时使用）"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
                <textarea
                  className="settings-textarea is-wide mono"
                  rows={6}
                  value={json}
                  onChange={(event) => setJson(event.target.value)}
                  spellCheck={false}
                />
                <details className="mcp-formats">
                  <summary>支持的格式（点击填入示例）</summary>
                  <div className="mcp-format-list">
                    {MCP_FORMATS.map((item) => (
                      <button
                        key={item.label}
                        className="mcp-format"
                        type="button"
                        onClick={() => setJson(item.value)}
                      >
                        <span className="mcp-format-label">{item.label}</span>
                        <span className="mcp-format-value">{item.value}</span>
                      </button>
                    ))}
                  </div>
                </details>
                <div className="settings-form-footer">
                  <p className="settings-form-hint mono">
                    写入 {target || '项目 .pi/mcp.json'}（项目级需项目被信任后生效）
                  </p>
                  <button
                    className="settings-button"
                    type="button"
                    disabled={busy || !json.trim()}
                    onClick={() => {
                      addMcpServer({ scope, json, name: name.trim() || undefined })
                      setShowAdd(false)
                    }}
                  >
                    {busy ? '写入中…' : '添加配置'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="settings-subhead">已配置 · {snapshot.mcpServers.length}</div>
      <div className="settings-list">
        {snapshot.mcpServers.map((server) => (
          <McpRow key={`${server.scope}-${server.name}`} server={server} />
        ))}
        {snapshot.mcpServers.length === 0 ? (
          <Empty icon="plug" title="没有配置 MCP 服务" text="在上方粘贴 JSON 配置，或直接编辑 mcp.json。" />
        ) : null}
      </div>
      {snapshot.mcpErrors.length > 0 ? (
        <div className="settings-warnings">
          {snapshot.mcpErrors.map((item, index) => (
            <div key={index}>{item}</div>
          ))}
        </div>
      ) : null}
    </>
  )
}

function ArchivedRow({
  item,
  selected,
  onToggle
}: {
  item: ArchivedSession
  selected: boolean
  onToggle: () => void
}): ReactElement {
  const restoreArchived = useAppStore((state) => state.restoreArchived)
  const deleteArchived = useAppStore((state) => state.deleteArchived)
  const [confirming, setConfirming] = useState(false)
  const title = item.name || item.firstMessage || '空会话'
  const date = new Date(item.archivedAt)
  const archivedAt = `${date.getMonth() + 1}-${String(date.getDate()).padStart(2, '0')} ${String(
    date.getHours()
  ).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  return (
    <div className="settings-row archive-row">
      <input
        className="archive-checkbox"
        type="checkbox"
        checked={selected}
        onChange={onToggle}
        aria-label="选择会话"
      />
      <div className="settings-row-main">
        <div className="settings-row-title">{title}</div>
        <div className="settings-row-sub">
          {workspaceName(item.cwd)} · {archivedAt}
          {item.messageCount ? ` · ${item.messageCount} 条消息` : ''}
        </div>
      </div>
      <div className="settings-actions">
        {confirming ? (
          <>
            <button className="settings-ghost" type="button" onClick={() => setConfirming(false)}>
              取消
            </button>
            <button
              className="settings-button is-danger"
              type="button"
              onClick={() => {
                deleteArchived(item.file)
                setConfirming(false)
              }}
            >
              确认删除
            </button>
          </>
        ) : (
          <>
            <button className="settings-ghost" type="button" onClick={() => restoreArchived(item.file)}>
              恢复
            </button>
            <button
              className="settings-ghost archive-delete"
              type="button"
              onClick={() => setConfirming(true)}
            >
              永久删除
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function ArchiveTab(): ReactElement {
  const archived = useAppStore((state) => state.archived)
  const loading = useAppStore((state) => state.archivedLoading)
  const requestArchived = useAppStore((state) => state.requestArchived)
  const deleteArchivedBatch = useAppStore((state) => state.deleteArchivedBatch)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    requestArchived()
  }, [requestArchived])

  useEffect(() => {
    setSelected((prev) => {
      if (prev.size === 0) return prev
      const valid = new Set(archived.map((item) => item.file))
      const next = new Set([...prev].filter((file) => valid.has(file)))
      return next.size === prev.size ? prev : next
    })
  }, [archived])

  const allSelected = archived.length > 0 && selected.size === archived.length

  const toggleAll = (): void => {
    setSelected(allSelected ? new Set() : new Set(archived.map((item) => item.file)))
  }

  const toggle = (file: string): void => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(file)) next.delete(file)
      else next.add(file)
      return next
    })
  }

  return (
    <>
      <SectionHead
        title="归档会话"
        hint="归档的会话不会出现在侧栏，可随时恢复或永久删除"
        action={
          <button className="settings-ghost" type="button" onClick={requestArchived}>
            刷新
          </button>
        }
      />
      {archived.length > 0 ? (
        <div className="archive-toolbar">
          <label className="archive-select-all">
            <input
              className="archive-checkbox"
              type="checkbox"
              checked={allSelected}
              onChange={toggleAll}
            />
            <span>全选</span>
          </label>
          <span className="settings-toolbar-count">
            {selected.size} / {archived.length}
          </span>
          <button
            className="settings-button is-danger archive-batch"
            type="button"
            disabled={selected.size === 0}
            onClick={() => setConfirming(true)}
          >
            批量删除
          </button>
        </div>
      ) : null}
      <div className="settings-list">
        {archived.map((item) => (
          <ArchivedRow
            key={item.file}
            item={item}
            selected={selected.has(item.file)}
            onToggle={() => toggle(item.file)}
          />
        ))}
        {archived.length === 0 ? (
          <div className="settings-muted">{loading ? '正在读取归档…' : '没有归档会话'}</div>
        ) : null}
      </div>

      {confirming ? (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirming(false)
          }}
        >
          <div className="modal confirm-modal" role="dialog" aria-label="永久删除选中的会话">
            <div className="confirm-head">永久删除选中的会话？</div>
            <p className="confirm-body">{`已选中 ${selected.size} 个会话，删除后无法恢复。`}</p>
            <div className="modal-foot">
              <button className="settings-ghost" type="button" onClick={() => setConfirming(false)}>
                取消
              </button>
              <button
                className="settings-button is-danger"
                type="button"
                onClick={() => {
                  deleteArchivedBatch([...selected])
                  setSelected(new Set())
                  setConfirming(false)
                }}
              >
                永久删除
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

const SHORTCUTS: Array<{ keys: string[]; label: string; hint?: string }> = [
  { keys: ['⌘', 'K'], label: '打开或关闭命令面板', hint: 'Windows / Linux 用 Ctrl + K' },
  { keys: ['⌘', 'N'], label: '新建会话' },
  { keys: ['⌘', 'B'], label: '收起或展开会话栏' },
  { keys: ['⌘', 'J'], label: '打开或关闭文件面板' },
  { keys: ['⌘', '⇧', 'B'], label: '打开内置浏览器' },
  { keys: ['⌘', '⇧', 'L'], label: '聚焦输入框' },
  { keys: ['⌘', '⇧', '1'], label: '切换到对话' },
  { keys: ['⌘', '⇧', '2'], label: '切换到轨迹' },
  { keys: ['⌘', '⇧', '3'], label: '切换到子代理' },
  { keys: ['⌘', '⇧', '4'], label: '切换到产物' }
]

function ShortcutsTab(): ReactElement {
  return (
    <>
      <SectionHead title="快捷键" hint="全局快捷键与命令面板说明" />
      <div className="settings-list">
        {SHORTCUTS.map((item) => (
          <div className="settings-row" key={item.label}>
            <div className="settings-row-main">
              <div className="settings-row-title">{item.label}</div>
              {item.hint ? <div className="settings-row-sub">{item.hint}</div> : null}
            </div>
            <div className="shortcut-keys">
              {item.keys.map((key) => (
                <kbd key={key}>{key}</kbd>
              ))}
            </div>
          </div>
        ))}
        <div className="settings-row">
          <div className="settings-row-main">
            <div className="settings-row-title">命令面板内操作</div>
            <div className="settings-row-sub">打开命令面板后可使用方向键与回车</div>
          </div>
          <div className="shortcut-keys">
            <kbd>↑</kbd>
            <kbd>↓</kbd>
            <kbd>↵</kbd>
            <kbd>Esc</kbd>
          </div>
        </div>
      </div>
    </>
  )
}

function AboutTab(_props: { snapshot: SettingsSnapshot }): ReactElement {
  const [info, setInfo] = useState<{
    version: string
    electron: string
    node: string
    pi: string | null
  } | null>(null)
  const [update, setUpdate] = useState<UpdateState | null>(null)
  const [busy, setBusy] = useState(false)
  const [notesOpen, setNotesOpen] = useState(false)
  const [diagnostics, setDiagnostics] = useState<{ path: string | null; error?: string } | null>(null)

  useEffect(() => {
    void window.pi.appInfo().then(setInfo)
    void window.pi.getUpdateState().then(setUpdate)
    // 主进程推状态：检查中 / 有新版 / 下载进度 / 已下载 / 出错
    return window.pi.onUpdateState(setUpdate)
  }, [])

  const check = async (): Promise<void> => {
    setBusy(true)
    try {
      setUpdate(await window.pi.checkForUpdates())
    } finally {
      setBusy(false)
    }
  }

  const download = async (): Promise<void> => {
    setBusy(true)
    try {
      await window.pi.downloadUpdate()
    } finally {
      setBusy(false)
    }
  }

  const exportDiagnostics = async (): Promise<void> => {
    setBusy(true)
    setDiagnostics(null)
    try {
      const result = await window.pi.exportDiagnostics()
      setDiagnostics(result)
      if (result.path) await window.pi.showInFolder(result.path)
    } finally {
      setBusy(false)
    }
  }

  const status = update?.status ?? 'idle'
  const percent = update?.percent ?? 0

  return (
    <div className="about-page">
      <div className="about-hero about-hero-solo">
        <div className="about-mark">
          <PiLogo size={26} />
        </div>
        <div className="about-meta">
          <div className="about-name">Pi Desktop</div>
          <div className="about-version">v{info?.version ?? '…'}</div>
          <div className="about-pi">
            <span>内置 pi</span>
            <span className="about-pi-version">v{info?.pi ?? '…'}</span>
          </div>
        </div>
      </div>

      <div className="about-update">
        <div className="about-update-head">
          <span>版本更新</span>
          {status === 'available' && update?.version ? (
            <span className="about-update-badge">v{update.version}</span>
          ) : null}
        </div>

        {status === 'checking' ? <div className="about-update-text">正在检查…</div> : null}
        {status === 'latest' ? <div className="about-update-text">已经是最新版本</div> : null}
        {status === 'available' ? (
          <div className="about-update-text">
            <span>发现新版本</span>
            {update?.version ? <span className="mono"> v{update.version}</span> : null}
          </div>
        ) : null}
        {status === 'downloading' ? (
          <div className="about-update-text">
            正在下载 {percent}%
            <div className="about-update-bar">
              <div className="about-update-bar-fill" style={{ width: `${Math.max(2, percent)}%` }} />
            </div>
          </div>
        ) : null}
        {status === 'downloaded' ? (
          <div className="about-update-text">
            {update?.manual ? '安装包已打开，拖到「应用程序」完成更新' : '已下载完成，重启后生效'}
          </div>
        ) : null}
        {status === 'error' ? (
          <div className="about-update-text is-error">{update?.error ?? '检查更新失败'}</div>
        ) : null}
        {status === 'idle' ? <div className="about-update-text">检查是否有新版本</div> : null}

        <div className="about-update-actions">
          {update?.notes && (status === 'available' || status === 'downloaded') ? (
            <button className="btn-ghost" type="button" onClick={() => setNotesOpen(true)}>
              查看更新内容
            </button>
          ) : null}
          {status === 'available' ? (
            <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void download()}>
              {update?.manual ? '下载安装包' : '下载更新'}
            </button>
          ) : status === 'downloaded' ? (
            <button className="btn btn-primary" type="button" onClick={() => window.pi.installUpdate()}>
              {update?.manual ? '打开安装包' : '重启并安装'}
            </button>
          ) : (
            <button
              className="btn-ghost"
              type="button"
              disabled={busy || status === 'checking' || status === 'downloading'}
              onClick={() => void check()}
            >
              检查更新
            </button>
          )}
        </div>
        <div className="about-diagnostics">
          <div className="about-diagnostics-copy">
            <span>诊断信息</span>
            <span className="about-diagnostics-hint">导出版本、运行环境和最近日志，便于排查问题</span>
          </div>
          <button className="btn-ghost" type="button" disabled={busy} onClick={() => void exportDiagnostics()}>
            导出诊断
          </button>
        </div>
        {diagnostics?.error ? <div className="about-update-text is-error">{diagnostics.error}</div> : null}
        {diagnostics?.path ? <div className="about-diagnostics-path" title={diagnostics.path}>{diagnostics.path}</div> : null}
      </div>
      {notesOpen && update ? (
        <UpdateNotesDialog
          update={update}
          busy={busy}
          onClose={() => setNotesOpen(false)}
          onPrimary={() => {
            if (update.status === 'available') void download()
            else if (update.status === 'downloaded') window.pi.installUpdate()
          }}
        />
      ) : null}
    </div>
  )
}

export function SettingsPanel(): ReactElement | null {
  const settingsOpen = useAppStore((state) => state.settingsOpen)
  const settings = useAppStore((state) => state.settings)
  const loading = useAppStore((state) => state.settingsLoading)
  const closeSettings = useAppStore((state) => state.closeSettings)
  const refreshSettings = useAppStore((state) => state.refreshSettings)
  const active = useAppStore((state) => state.active)
  const settingsTab = useAppStore((state) => state.settingsTab)
  // 兼容旧状态里已经移除的 appearance 页
  const tab = (settingsTab === 'appearance' ? 'general' : settingsTab) as Tab
  const openSettings = useAppStore((state) => state.openSettings)

  useEffect(() => {
    if (!settingsOpen) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') closeSettings()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [settingsOpen, closeSettings])

  if (!settingsOpen) return null

  /** 插件是独立页面：不显示设置导航和其它设置项 */
  const pluginsOnly = tab === 'plugin-manage' || tab === 'plugin-market'
  const pluginsTitle = '插件'

  return (
    <div
      className={`settings-overlay ${pluginsOnly ? 'is-plugin-modal' : ''} ${active ? '' : 'is-no-rail'}`}
      onMouseDown={
        pluginsOnly
          ? (event) => {
              if (event.target === event.currentTarget) closeSettings()
            }
          : undefined
      }
    >
      <div className="settings-panel" role="dialog" aria-label={pluginsOnly ? pluginsTitle : '设置'}>
        <header className="settings-head">
          <div className="settings-head-title">
            <Icon name={pluginsOnly ? 'box' : 'gear'} size={15} />
            <span>{pluginsOnly ? pluginsTitle : '设置'}</span>
          </div>
          <div className="settings-head-actions">
            {pluginsOnly ? (
              <div className="settings-head-switch">
                <button
                  className={tab === 'plugin-manage' ? 'is-active' : ''}
                  type="button"
                  onClick={() => openSettings('plugin-manage')}
                >
                  已安装
                </button>
                <button
                  className={tab === 'plugin-market' ? 'is-active' : ''}
                  type="button"
                  onClick={() => openSettings('plugin-market')}
                >
                  市场
                </button>
              </div>
            ) : null}
            <button className="icon-button" type="button" title="重新扫描" onClick={refreshSettings}>
              <Icon name="refresh" size={15} />
            </button>
            <button className="icon-button" type="button" title="关闭 (Esc)" onClick={closeSettings}>
              <Icon name="x" size={15} />
            </button>
          </div>
        </header>

        <div className={`settings-body ${pluginsOnly ? 'is-single' : ''}`}>
          {pluginsOnly ? null : (
          <nav className="settings-nav">
            {TABS.map((item) => (
              <button
                key={item.id}
                className={`settings-nav-item ${tab === item.id ? 'is-active' : ''}`}
                type="button"
                onClick={() => openSettings(item.id)}
              >
                <Icon name={item.icon} size={15} />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
          )}

          <section className="settings-content">
            <div className="settings-content-inner">
              {loading && !settings ? <div className="settings-loading">正在读取配置…</div> : null}
              {!settings && !loading ? <div className="settings-loading">没有可用的配置信息</div> : null}
              {settings ? (
                <>
                  {tab === 'general' ? (
                    <>
                      <GeneralTab snapshot={settings} />
                      <AppearanceTab snapshot={settings} />
                    </>
                  ) : null}
                  {tab === 'shortcuts' ? <ShortcutsTab /> : null}
                  {tab === 'modes' ? <ModesTab snapshot={settings} /> : null}
                  {tab === 'models' ? <ModelsTab snapshot={settings} /> : null}
                  {tab === 'skills' ? <SkillsTab snapshot={settings} /> : null}
                  {tab === 'subagents' ? <SubagentsTab snapshot={settings} /> : null}
                  {tab === 'plugin-manage' ? <PluginManageTab snapshot={settings} /> : null}
                  {tab === 'plugin-market' ? <PluginMarketTab /> : null}
                  {tab === 'mcp' ? <McpTab snapshot={settings} /> : null}
                  {tab === 'context' ? <ContextTab /> : null}
                  {tab === 'archive' ? <ArchiveTab /> : null}
                  {tab === 'about' ? <AboutTab snapshot={settings} /> : null}
                </>
              ) : null}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
