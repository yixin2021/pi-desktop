import { useEffect, type ReactElement } from 'react'
import type { UpdateState } from '../../../shared/protocol'
import { Icon } from './Icon'
import { Markdown } from './Markdown'

const BLOCK_TAGS = new Set([
  'P',
  'DIV',
  'SECTION',
  'ARTICLE',
  'UL',
  'OL',
  'LI',
  'PRE',
  'BLOCKQUOTE',
  'TABLE',
  'TR',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6'
])

/** electron-updater 从 GitHub 拿到的可能是 HTML，转成带换行的纯文本 */
function htmlToText(html: string): string {
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const walk = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/\s+/g, ' ')
      if (node.nodeType !== Node.ELEMENT_NODE) return ''
      const el = node as HTMLElement
      const tag = el.tagName
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return ''
      const inner = Array.from(el.childNodes).map(walk).join('')
      if (tag === 'BR') return '\n'
      if (tag === 'LI') return `- ${inner.trim()}\n`
      if (/^H[1-6]$/.test(tag)) return `\n${inner.trim()}\n`
      if (BLOCK_TAGS.has(tag)) return `\n${inner.trim()}\n`
      return inner
    }
    return Array.from(doc.body.childNodes)
      .map(walk)
      .join('')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  } catch {
    return html
  }
}

function looksLikeHtml(notes: string): boolean {
  return /<(h[1-6]|p|div|ul|ol|li|br|pre|blockquote|table|tr|strong|em|code|a)\b/i.test(notes)
}

interface UpdateNotesDialogProps {
  update: UpdateState
  busy?: boolean
  onClose: () => void
  onPrimary: () => void
}

/** 版本更新弹窗：自动提醒或从设置页 / 左下角提醒里手动打开 */
export function UpdateNotesDialog({
  update,
  busy = false,
  onClose,
  onPrimary
}: UpdateNotesDialogProps): ReactElement {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const status = update.status
  const notes = update.notes?.trim() ?? ''
  const html = notes ? looksLikeHtml(notes) : false
  const body = html ? htmlToText(notes) : notes
  const primaryLabel =
    status === 'available'
      ? update.manual
        ? '下载安装包'
        : '下载更新'
      : status === 'downloaded'
        ? update.manual
          ? '打开安装包'
          : '重启并安装'
        : ''

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="modal update-dialog" role="dialog" aria-label="版本更新">
        <div className="modal-head">
          <span className="modal-title">版本更新</span>
          <button className="icon-button" type="button" title="关闭" onClick={onClose}>
            <Icon name="x" size={14} />
          </button>
        </div>
        <div className="update-dialog-body">
          <div className="update-dialog-meta">
            {update.version ? <span className="about-update-badge">v{update.version}</span> : null}
            <span className="mono">当前 v{update.currentVersion}</span>
          </div>
          {body ? (
            html ? (
              <div className="update-dialog-notes">{body}</div>
            ) : (
              <div className="update-dialog-notes">
                <Markdown text={body} />
              </div>
            )
          ) : (
            <div className="update-dialog-empty">这个版本没有提供更新说明。</div>
          )}
        </div>
        <div className="modal-foot">
          <button className="btn-ghost" type="button" onClick={onClose}>
            稍后
          </button>
          {primaryLabel ? (
            <button className="btn btn-primary" type="button" disabled={busy} onClick={onPrimary}>
              {primaryLabel}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
