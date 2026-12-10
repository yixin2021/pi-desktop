import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import type {
  CreateScheduledTaskInput,
  ScheduledTaskRecord,
  ScheduledTaskSchedule,
  SessionMeta
} from '../../../shared/protocol'
import { useAppStore, workspaceLabel, workspaceName } from '../store/app-store'
import { dateLocale } from '../lib/format'
import type { Locale } from '../lib/i18n'
import { Icon } from './Icon'

const WEEKDAYS: Record<Locale, string[]> = {
  zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
}
const REFRESH_MS = 30_000

interface EditorState {
  taskId: string | null
  title: string
  instruction: string
  workspace: string
  target: 'new' | 'existing'
  sessionFile: string
  frequency: 'once' | 'daily' | 'weekly'
  onceAt: string
  clock: string
  days: number[]
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function toLocalInput(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function defaultOnceAt(): string {
  return toLocalInput(new Date(Date.now() + 60 * 60 * 1000).toISOString())
}

function clockOf(schedule: ScheduledTaskSchedule | undefined): string {
  if (schedule && schedule.kind !== 'once') return `${pad(schedule.hour)}:${pad(schedule.minute)}`
  const now = new Date()
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`
}

function invalidTimeError(locale: Locale): Error {
  return new Error(locale === 'en' ? 'Invalid run time' : '运行时间无效')
}

function emptyEditor(workspace: string): EditorState {
  return {
    taskId: null,
    title: '',
    instruction: '',
    workspace,
    target: 'new',
    sessionFile: '',
    frequency: 'daily',
    onceAt: defaultOnceAt(),
    clock: clockOf(undefined),
    days: [1]
  }
}

function editorOf(task: ScheduledTaskRecord): EditorState {
  return {
    taskId: task.id,
    title: task.title,
    instruction: task.instruction,
    workspace: task.target.workspace,
    target: task.target.sessionFile ? 'existing' : 'new',
    sessionFile: task.target.sessionFile ?? '',
    frequency: task.schedule.kind,
    onceAt: task.schedule.kind === 'once' ? toLocalInput(task.schedule.at) : defaultOnceAt(),
    clock: clockOf(task.schedule),
    days: task.schedule.kind === 'weekly' ? [...task.schedule.days] : [1]
  }
}

function scheduleOf(editor: EditorState, locale: Locale): ScheduledTaskSchedule {
  if (editor.frequency === 'once') {
    const date = new Date(editor.onceAt)
    if (!editor.onceAt || Number.isNaN(date.getTime())) throw invalidTimeError(locale)
    return { kind: 'once', at: date.toISOString() }
  }
  const [hourText, minuteText] = editor.clock.split(':')
  const hour = Number(hourText)
  const minute = Number(minuteText)
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw invalidTimeError(locale)
  }
  if (editor.frequency === 'weekly') {
    return { kind: 'weekly', days: editor.days, hour, minute }
  }
  return { kind: 'daily', hour, minute }
}

function scheduleLabel(schedule: ScheduledTaskSchedule, locale: Locale): string {
  if (schedule.kind === 'once') return locale === 'en' ? 'Once' : '仅一次'
  const clock = `${pad(schedule.hour)}:${pad(schedule.minute)}`
  if (schedule.kind === 'daily') {
    return locale === 'en' ? `Daily ${clock}` : `每天 ${clock}`
  }
  const separator = locale === 'en' ? ', ' : '、'
  return `${schedule.days.map((day) => WEEKDAYS[locale][day]).join(separator)} ${clock}`
}

function formatDate(iso: string | undefined, locale: Locale): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(dateLocale(locale), {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function errorText(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return text.replace(/^Error:\s*/, '')
}

function StatusBadge({
  status,
  locale
}: {
  status: ScheduledTaskRecord['status']
  locale: Locale
}): ReactElement {
  const label =
    status === 'active'
      ? locale === 'en'
        ? 'Active'
        : '运行中'
      : status === 'paused'
        ? locale === 'en'
          ? 'Paused'
          : '已暂停'
        : locale === 'en'
          ? 'Completed'
          : '已完成'
  return <span className={`scheduled-status is-${status}`}>{label}</span>
}

export function ScheduledTasksPanel(): ReactElement {
  const locale = useAppStore((state) => state.locale)
  const active = useAppStore((state) => state.active)
  const recentWorkspaces = useAppStore((state) => state.recentWorkspaces)
  const scratchWorkspace = useAppStore((state) => state.scratchWorkspace)
  const allSessions = useAppStore((state) => state.allSessions)
  const setMainView = useAppStore((state) => state.setMainView)
  const [tasks, setTasks] = useState<ScheduledTaskRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editor, setEditor] = useState<EditorState | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const workspaces = useMemo(() => {
    const list = [active, ...recentWorkspaces, scratchWorkspace].filter(
      (item): item is string => Boolean(item)
    )
    return [...new Set(list)]
  }, [active, recentWorkspaces, scratchWorkspace])

  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true)
    try {
      setTasks(await window.pi.scheduledTasks())
      setError(null)
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const timer = window.setInterval(() => void refresh(), REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [refresh])

  const openCreate = (): void => {
    const workspace = active ?? workspaces[0] ?? ''
    setEditor(emptyEditor(workspace))
    setError(null)
  }

  const openEdit = (task: ScheduledTaskRecord): void => {
    setEditor(editorOf(task))
    setError(null)
  }

  const sessionsFor = (workspace: string): SessionMeta[] =>
    allSessions
      .filter((session) => session.cwd === workspace && Boolean(session.file) && !session.draft)
      .sort((left, right) => (right.modified ?? 0) - (left.modified ?? 0))

  const save = async (): Promise<void> => {
    if (!editor) return
    if (!editor.title.trim() || !editor.instruction.trim()) {
      setError(locale === 'en' ? 'Enter a title and instruction' : '请填写标题和指令')
      return
    }
    if (!editor.workspace) {
      setError(locale === 'en' ? 'Choose a workspace' : '请选择工作区')
      return
    }
    if (editor.target === 'existing' && !editor.sessionFile) {
      setError(locale === 'en' ? 'Choose the existing chat to write to' : '请选择要写入的现有会话')
      return
    }
    if (editor.frequency === 'weekly' && editor.days.length === 0) {
      setError(locale === 'en' ? 'Select at least one day for a weekly task' : '每周任务至少选择一天')
      return
    }
    let schedule: ScheduledTaskSchedule
    try {
      schedule = scheduleOf(editor, locale)
    } catch {
      setError(locale === 'en' ? 'Invalid run time format' : '运行时间格式无效')
      return
    }
    const target = {
      workspace: editor.workspace,
      sessionFile: editor.target === 'existing' ? editor.sessionFile : null
    }
    setSaving(true)
    setError(null)
    try {
      if (editor.taskId) {
        const current = tasks.find((task) => task.id === editor.taskId)
        const next = await window.pi.updateScheduledTask({
          id: editor.taskId,
          patch: {
            title: editor.title.trim(),
            instruction: editor.instruction.trim(),
            schedule,
            target,
            ...(current?.status === 'completed' ? { status: 'active' as const } : {})
          }
        })
        setTasks(next)
      } else {
        const input: CreateScheduledTaskInput = {
          title: editor.title.trim(),
          instruction: editor.instruction.trim(),
          schedule,
          target
        }
        setTasks(await window.pi.createScheduledTask(input))
      }
      setEditor(null)
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (task: ScheduledTaskRecord): Promise<void> => {
    setBusyId(task.id)
    setError(null)
    try {
      setTasks(
        await window.pi.updateScheduledTask({
          id: task.id,
          patch: { status: task.status === 'active' ? 'paused' : 'active' }
        })
      )
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (task: ScheduledTaskRecord): Promise<void> => {
    const message =
      locale === 'en'
        ? `Delete scheduled task "${task.title}"?`
        : `删除定时任务「${task.title}」？`
    if (!window.confirm(message)) return
    setBusyId(task.id)
    setError(null)
    try {
      setTasks(await window.pi.deleteScheduledTask(task.id))
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      setBusyId(null)
    }
  }

  const editorSessions = editor ? sessionsFor(editor.workspace) : []
  const activeCount = tasks.filter((task) => task.status === 'active').length

  return (
    <div className="scheduled-panel">
      <div className="trace-head">
        <div className="trace-title">
          定时任务
          <span className="trace-sub">
            {tasks.length > 0 ? `${activeCount}/${tasks.length} 个运行中` : '还没有任务'}
          </span>
        </div>
        <div className="trace-head-actions">
          <button
            type="button"
            className="trace-back"
            title="刷新"
            disabled={loading}
            onClick={() => void refresh()}
          >
            <Icon name="refresh" size={12} />
            {loading ? '刷新中' : '刷新'}
          </button>
          <button type="button" className="trace-back" onClick={() => setMainView('chat')}>
            <Icon name="chevron-left" size={12} />
            回到对话
          </button>
        </div>
      </div>

      <div className="scheduled-body">
        <section className="scheduled-intro">
          <div>
            <h2>本机定时执行</h2>
            <p>
              <span>应用打开时在本机按计划运行，不会在云端执行；退出应用后任务不会触发。</span>{' '}
              <span>每个任务使用独立的后台 agent 会话，不占用当前窗口。</span>
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Icon name="plus" size={13} />
            新建任务
          </button>
        </section>

        <p className="scheduled-warning">
          <Icon name="shield" size={13} />
          无人值守任务会以完全权限执行指令，只创建你信任的内容。指定现有会话时，避免同时在主窗口继续同一会话。
        </p>

        {error ? <div className="scheduled-error">{error}</div> : null}

        {editor ? (
          <form
            className="scheduled-editor"
            onSubmit={(event) => {
              event.preventDefault()
              void save()
            }}
          >
            <div className="scheduled-editor-head">
              <h2>{editor.taskId ? '编辑任务' : '新建任务'}</h2>
              <button
                type="button"
                className="icon-button"
                title="关闭"
                onClick={() => setEditor(null)}
              >
                <Icon name="x" size={14} />
              </button>
            </div>

            <label className="scheduled-field">
              <span>标题</span>
              <input
                className="settings-input"
                value={editor.title}
                maxLength={120}
                placeholder="例如：每天早上检查依赖更新"
                onChange={(event) => setEditor({ ...editor, title: event.target.value })}
              />
            </label>

            <label className="scheduled-field">
              <span>指令</span>
              <textarea
                className="settings-textarea"
                rows={4}
                value={editor.instruction}
                placeholder="任务触发后发给 agent 的完整指令"
                onChange={(event) => setEditor({ ...editor, instruction: event.target.value })}
              />
            </label>

            <label className="scheduled-field">
              <span>工作区</span>
              <select
                className="settings-select"
                value={editor.workspace}
                onChange={(event) =>
                  setEditor({
                    ...editor,
                    workspace: event.target.value,
                    sessionFile: ''
                  })
                }
              >
                {workspaces.map((workspace) => (
                  <option key={workspace} value={workspace}>
                    {workspaceLabel(workspace, scratchWorkspace) === workspaceName(workspace)
                      ? workspaceName(workspace)
                      : `${workspaceLabel(workspace, scratchWorkspace)} · ${workspaceName(workspace)}`}
                  </option>
                ))}
              </select>
            </label>

            <fieldset className="scheduled-field">
              <legend>运行位置</legend>
              <label className="scheduled-choice">
                <input
                  type="radio"
                  checked={editor.target === 'new'}
                  onChange={() => setEditor({ ...editor, target: 'new', sessionFile: '' })}
                />
                每次新建会话
              </label>
              <label className="scheduled-choice">
                <input
                  type="radio"
                  checked={editor.target === 'existing'}
                  onChange={() => setEditor({ ...editor, target: 'existing' })}
                />
                写入现有会话
              </label>
              {editor.target === 'existing' ? (
                <select
                  className="settings-select"
                  value={editor.sessionFile}
                  onChange={(event) => setEditor({ ...editor, sessionFile: event.target.value })}
                >
                  <option value="">选择会话…</option>
                  {editorSessions.map((session) => (
                    <option key={session.file ?? session.id} value={session.file ?? ''}>
                      {session.name || session.firstMessage || '未命名会话'}
                    </option>
                  ))}
                </select>
              ) : null}
            </fieldset>

            <fieldset className="scheduled-field">
              <legend>频率</legend>
              <div className="scheduled-segments">
                {(['once', 'daily', 'weekly'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    className={editor.frequency === kind ? 'is-active' : ''}
                    onClick={() => setEditor({ ...editor, frequency: kind })}
                  >
                    {kind === 'once' ? '一次' : kind === 'daily' ? '每天' : '每周'}
                  </button>
                ))}
              </div>
              {editor.frequency === 'once' ? (
                <input
                  className="settings-input"
                  type="datetime-local"
                  value={editor.onceAt}
                  onChange={(event) => setEditor({ ...editor, onceAt: event.target.value })}
                />
              ) : (
                <input
                  className="settings-input"
                  type="time"
                  value={editor.clock}
                  onChange={(event) => setEditor({ ...editor, clock: event.target.value })}
                />
              )}
              {editor.frequency === 'weekly' ? (
                <div className="scheduled-days">
                  {WEEKDAYS[locale].map((label, day) => (
                    <button
                      key={label}
                      type="button"
                      className={editor.days.includes(day) ? 'is-active' : ''}
                      onClick={() =>
                        setEditor({
                          ...editor,
                          days: editor.days.includes(day)
                            ? editor.days.filter((item) => item !== day)
                            : [...editor.days, day].sort((left, right) => left - right)
                        })
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : null}
            </fieldset>

            <div className="scheduled-editor-actions">
              <button type="button" className="btn" onClick={() => setEditor(null)}>
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? '保存中…' : editor.taskId ? '保存修改' : '创建任务'}
              </button>
            </div>
          </form>
        ) : null}

        {tasks.length === 0 && !loading ? (
          <div className="scheduled-empty">
            <Icon name="clock" size={20} />
            <p>还没有定时任务。新建一个任务，让 agent 在固定时间自动检查或整理内容。</p>
          </div>
        ) : null}

        <div className="scheduled-list">
          {tasks.map((task) => (
            <article key={task.id} className={`scheduled-card is-${task.status}`}>
              <header className="scheduled-card-head">
                <div className="scheduled-card-title">
                  <strong>{task.title}</strong>
                  <StatusBadge status={task.status} locale={locale} />
                </div>
                <div className="scheduled-card-actions">
                  {task.status !== 'completed' ? (
                    <button
                      type="button"
                      className="icon-button"
                      title={
                        task.status === 'active'
                          ? locale === 'en'
                            ? 'Pause'
                            : '暂停'
                          : locale === 'en'
                            ? 'Resume'
                            : '恢复'
                      }
                      disabled={busyId === task.id}
                      onClick={() => void toggle(task)}
                    >
                      <Icon name={task.status === 'active' ? 'pause' : 'play'} size={13} />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="icon-button"
                    title="编辑"
                    onClick={() => openEdit(task)}
                  >
                    <Icon name="pencil" size={13} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    title="删除"
                    disabled={busyId === task.id}
                    onClick={() => void remove(task)}
                  >
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </header>
              <p className="scheduled-card-instruction">{task.instruction}</p>
              <div className="scheduled-card-meta">
                <span>
                  <Icon name="clock" size={12} />
                  {scheduleLabel(task.schedule, locale)}
                </span>
                <span>
                  {locale === 'en' ? 'Next:' : '下次：'}
                  {task.nextRunAt ? formatDate(task.nextRunAt, locale) : '—'}
                </span>
                <span>
                  {task.target.sessionFile ? '现有会话' : '每次新建会话'} ·{' '}
                  {workspaceLabel(task.target.workspace, scratchWorkspace)}
                </span>
              </div>
              {task.lastError ? (
                <p className="scheduled-card-error">
                  <Icon name="alert" size={12} />
                  {locale === 'en' ? 'Last failure:' : '最近失败：'} {task.lastError}
                </p>
              ) : null}
              {task.runs.length > 0 ? (
                <details className="scheduled-runs">
                  <summary>
                    {locale === 'en' ? `Run history (${task.runs.length})` : `运行记录（${task.runs.length}）`}
                  </summary>
                  <ul>
                    {[...task.runs]
                      .reverse()
                      .slice(0, 6)
                      .map((run) => (
                        <li key={run.id} className={run.outcome === 'failed' ? 'is-failed' : ''}>
                          <span>{formatDate(run.firedAt, locale)}</span>
                          <span>
                            {run.outcome === 'failed'
                              ? locale === 'en'
                                ? 'Failed'
                                : '失败'
                              : locale === 'en'
                                ? 'Completed'
                                : '已完成'}
                          </span>
                          {run.error ? <span className="scheduled-run-error">{run.error}</span> : null}
                        </li>
                      ))}
                  </ul>
                </details>
              ) : null}
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}
