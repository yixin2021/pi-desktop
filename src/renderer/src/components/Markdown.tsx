import { memo, useState, type ReactElement, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useAppStore } from '../store/app-store'
import { Icon } from './Icon'

function resolveImageSource(src: string | undefined, imageBasePath: string | undefined): string | undefined {
  if (!src || !imageBasePath) return src
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(src)) return src
  try {
    const base = imageBasePath.replace(/\\/g, '/')
    const directory = base.slice(0, base.lastIndexOf('/') + 1)
    const resolved = new URL(src, `file://${directory.startsWith('/') ? '' : '/'}${directory}`)
    if (resolved.protocol !== 'file:') return src
    let path = decodeURIComponent(resolved.pathname)
    // Windows file URL 会带一个前导 slash，本地路径本身不需要
    if (/^\/[a-z]:\//i.test(path)) path = path.slice(1)
    return `/api/workspace-raw?path=${encodeURIComponent(path)}`
  } catch {
    return src
  }
}

function CodeBlock({ children }: { children?: ReactNode }): ReactElement {
  const [copied, setCopied] = useState(false)
  const child = Array.isArray(children) ? children[0] : children
  const props = (child as ReactElement<{ className?: string; children?: ReactNode }> | undefined)?.props
  const className = props?.className ?? ''
  const language = /language-([\w-]+)/.exec(className)?.[1] ?? 'text'
  const code = String(props?.children ?? '').replace(/\n$/, '')

  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }

  return (
    <div className="code-block">
      <div className="code-block-bar">
        <span className="code-lang">{language}</span>
        <button className="code-copy" onClick={copy} type="button">
          <Icon name={copied ? 'check' : 'copy'} size={13} />
          {copied ? '已复制' : '复制'}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  )
}

export const Markdown = memo(function Markdown({
  text,
  imageBasePath
}: {
  text: string
  /** Web 文件预览：把相对图片解析到工作区文件接口 */
  imageBasePath?: string
}): ReactElement {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          code: ({ className, children }) =>
            className ? (
              <code className={className}>{children}</code>
            ) : (
              <code className="inline-code">{children}</code>
            ),
          a: ({ href, children }) => (
            <a
              href={href}
              onClick={(event) => {
                event.preventDefault()
                if (!href) return
                if (/^https?:\/\//i.test(href)) useAppStore.getState().openBrowser(href)
                else void window.pi.openExternal(href)
              }}
            >
              {children}
            </a>
          ),
          img: ({ node: _node, src, ...props }) => (
            <img
              {...props}
              src={resolveImageSource(src, imageBasePath)}
              loading={imageBasePath ? 'lazy' : undefined}
            />
          )
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  )
})
