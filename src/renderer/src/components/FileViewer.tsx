import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { CodeFold, FilePreview } from '../../../shared/protocol'
import { computeFolds, isFoldable } from '../lib/folds'
import { highlightCode, languageOf } from '../lib/highlight'
import { Icon } from './Icon'
import { Markdown } from './Markdown'

interface FileViewerProps {
  preview: FilePreview
  /** 用于判断语言与 Markdown 的文件路径 */
  path: string
  editing: boolean
  draft?: string
  saving: boolean
  saveError: string | null
  onStartEdit: () => void
  onDraftChange: (content: string) => void
  onCancelEdit: () => void
  onSave: () => void
  onSelectText?: (event: React.MouseEvent<HTMLElement>) => void
}

function formatSize(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${Math.round(size / 102.4) / 10} KB`
  return `${Math.round(size / 104857.6) / 10} MB`
}

const KIND_ICON: Record<CodeFold['kind'], string> = {
  function: 'terminal',
  class: 'box',
  block: 'panel',
  import: 'arrow-right',
  comment: 'message'
}

/** 代码视图：高亮 + 可折叠块（按语言解析方法/类） */
function CodeView({
  code,
  path,
  onSelectText
}: {
  code: string
  path: string
  onSelectText?: (event: React.MouseEvent<HTMLElement>) => void
}): ReactElement {
  const language = languageOf(path)
  const lines = useMemo(() => code.split('\n'), [code])
  const html = useMemo(() => highlightCode(code, path), [code, path])
  // 高亮结果是逐行拼接的，按行切回来才能和折叠区间对应
  const htmlLines = useMemo(() => html.split('\n'), [html])
  const folds = useMemo(
    () => (isFoldable(language) ? computeFolds(code, language) : []),
    [code, language]
  )
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())

  // 切换文件时清空折叠状态
  useEffect(() => setCollapsed(new Set()), [path])

  /** 被折叠区间覆盖的行（区间内但非起始行）不渲染 */
  const hidden = useMemo(() => {
    const set = new Set<number>()
    for (const fold of folds) {
      if (!collapsed.has(fold.start)) continue
      for (let line = fold.start + 1; line <= fold.end; line++) set.add(line)
    }
    return set
  }, [folds, collapsed])

  const foldAt = useMemo(() => {
    const map = new Map<number, CodeFold>()
    for (const fold of folds) map.set(fold.start, fold)
    return map
  }, [folds])

  const toggle = (start: number): void => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(start)) next.delete(start)
      else next.add(start)
      return next
    })
  }

  return (
    <div className="code-view" data-no-i18n>
      <div className="code-view-rail">
        {lines.map((_, index) => {
          const line = index + 1
          const fold = foldAt.get(line)
          const isCollapsed = fold ? collapsed.has(line) : false
          if (hidden.has(line)) return null
          return (
            <div className="code-gutter" key={line}>
              {fold ? (
                <button
                  className={`code-fold ${isCollapsed ? 'is-collapsed' : ''}`}
                  type="button"
                  title={isCollapsed ? `展开 ${fold.label}` : `折叠 ${fold.label}`}
                  onClick={() => toggle(line)}
                >
                  <Icon name={isCollapsed ? 'chevron-right' : 'chevron-down'} size={10} />
                </button>
              ) : (
                <span className="code-fold-spacer" />
              )}
              <span className="code-ln">{line}</span>
            </div>
          )
        })}
      </div>
      <pre className="code-body" onMouseUp={onSelectText}>
        {lines.map((_, index) => {
          const line = index + 1
          if (hidden.has(line)) return null
          const fold = foldAt.get(line)
          const isCollapsed = fold ? collapsed.has(line) : false
          return (
            <div className={`code-line ${fold ? 'is-fold-start' : ''}`} key={line}>
              <span
                className="code-text hljs"
                // 高亮结果是 highlight.js 生成的受控 HTML，不含用户输入标签
                dangerouslySetInnerHTML={{ __html: htmlLines[index] ?? ' ' }}
              />
              {fold && isCollapsed ? (
                <button className="code-fold-hint" type="button" onClick={() => toggle(line)}>
                  <Icon name={KIND_ICON[fold.kind]} size={10} />
                  {fold.end - fold.start + 1} 行已折叠
                </button>
              ) : null}
            </div>
          )
        })}
      </pre>
    </div>
  )
}

function CodeEditor({
  code,
  path,
  onChange
}: {
  code: string
  path: string
  onChange: (content: string) => void
}): ReactElement {
  const railRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const lines = useMemo(() => code.split('\n'), [code])

  useEffect(() => {
    const input = inputRef.current
    const rail = railRef.current
    if (!input || !rail) return
    rail.scrollTop = 0
    input.scrollTop = 0
    input.scrollLeft = 0
  }, [path])

  const insertTab = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Tab' || event.metaKey || event.ctrlKey || event.altKey) return
    event.preventDefault()
    const input = event.currentTarget
    const start = input.selectionStart
    const end = input.selectionEnd
    input.setRangeText('  ', start, end, 'end')
    onChange(input.value)
    requestAnimationFrame(() => input.setSelectionRange(start + 2, start + 2))
  }

  return (
    <div className="code-editor" data-no-i18n>
      <div className="code-editor-rail" ref={railRef} aria-hidden="true">
        {lines.map((_, index) => (
          <span key={index}>{index + 1}</span>
        ))}
      </div>
      <textarea
        ref={inputRef}
        className="code-editor-input"
        aria-label="编辑文件内容"
        value={code}
        wrap="off"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        onChange={(event) => onChange(event.currentTarget.value)}
        onKeyDown={insertTab}
        onScroll={(event) => {
          if (railRef.current) railRef.current.scrollTop = event.currentTarget.scrollTop
        }}
      />
    </div>
  )
}

export function FileViewer({
  preview,
  path,
  editing,
  draft,
  saving,
  saveError,
  onStartEdit,
  onDraftChange,
  onCancelEdit,
  onSave,
  onSelectText
}: FileViewerProps): ReactElement {
  const isMarkdown = /\.(md|mdx|markdown)$/i.test(path)
  const [mode, setMode] = useState<'preview' | 'source'>(isMarkdown ? 'preview' : 'source')
  const canEdit = preview.content !== null && !preview.binary && !preview.truncated && !preview.error

  useEffect(() => {
    setMode(/\.(md|mdx|markdown)$/i.test(path) ? 'preview' : 'source')
  }, [path])

  const content = editing ? (draft ?? preview.content ?? '') : (preview.content ?? '')
  const language = languageOf(path)

  return (
    <>
      <div className="file-panel-meta">
        <span className="file-panel-name">{path.split('/').pop()}</span>
        <span className="file-panel-path mono">{preview.path}</span>
        <span className="file-lang">{language}</span>
        {isMarkdown && !editing ? (
          <span className="file-mode-switch" role="group" aria-label="Markdown 显示模式">
            <button
              className={mode === 'preview' ? 'is-active' : ''}
              type="button"
              onClick={() => setMode('preview')}
            >
              预览
            </button>
            <button
              className={mode === 'source' ? 'is-active' : ''}
              type="button"
              onClick={() => setMode('source')}
            >
              源码
            </button>
          </span>
        ) : null}
        {editing ? (
          <span className="file-edit-actions">
            <button type="button" disabled={saving} onClick={onCancelEdit}>
              取消
            </button>
            <button className="is-primary" type="button" disabled={saving} onClick={onSave}>
              {saving ? <span className="spinner" /> : <Icon name="check" size={11} />}
              {saving ? '保存中…' : '保存'}
            </button>
          </span>
        ) : canEdit ? (
          <button className="file-edit-button" type="button" onClick={onStartEdit}>
            <Icon name="pencil" size={11} />
            编辑
          </button>
        ) : null}
        <span className="file-panel-size">{formatSize(preview.size)}</span>
      </div>
      {preview.binary ? (
        <div className="file-panel-empty">二进制文件，无法预览</div>
      ) : editing ? (
        <>
          {saveError ? <div className="file-save-error">{saveError}</div> : null}
          <CodeEditor code={content} path={path} onChange={onDraftChange} />
        </>
      ) : mode === 'preview' && isMarkdown ? (
        <div className="file-markdown" data-no-i18n>
          <Markdown text={content} />
        </div>
      ) : (
        <CodeView code={content} path={path} onSelectText={onSelectText} />
      )}
      {preview.truncated ? <div className="file-panel-note">已截断，仅显示前 256 KB</div> : null}
    </>
  )
}
