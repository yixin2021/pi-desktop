import type { CSSProperties, ReactElement } from 'react'

const strokeProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
}

const paths: Record<string, ReactElement> = {
  plus: <path d="M8 3.2v9.6M3.2 8h9.6" />,
  // 跳到最新消息
  'arrow-down': <path d="M8 3v9.6M4.4 9 8 12.7l3.6-3.7" />,
  // 全屏查看 / 退出全屏
  expand: <path d="M6.2 2.8H2.8v3.4M9.8 2.8h3.4v3.4M6.2 13.2H2.8V9.8M9.8 13.2h3.4V9.8" />,
  collapse: <path d="M2.8 6.2h3.4V2.8M13.2 6.2H9.8V2.8M2.8 9.8h3.4v3.4M13.2 9.8H9.8v3.4" />,
  'chevron-down': <path d="m4 6 4 4 4-4" />,
  'chevron-right': <path d="m6 4 4 4-4 4" />,
  'chevron-left': <path d="m10 4-4 4 4 4" />,
  send: <path d="M8 12.6V3.6M4.4 7.2 8 3.5l3.6 3.7" />,
  stop: <rect x="4.4" y="4.4" width="7.2" height="7.2" rx="1.8" fill="currentColor" stroke="none" />,
  folder: <path d="M2.4 4.6c0-.6.5-1 1-1h2.3l1.3 1.5h5.6c.6 0 1 .4 1 1v5.9c0 .6-.4 1-1 1H3.4c-.5 0-1-.4-1-1z" />,
  message: <path d="M13.2 8.4c0 2.4-2.3 4.4-5.2 4.4-.7 0-1.4-.1-2-.4L3 13.4l.8-2.3c-.7-.7-1.1-1.7-1.1-2.7C2.7 6 5 4 7.9 4s5.3 2 5.3 4.4Z" />,
  terminal: <><path d="m3.4 5.2 3 2.8-3 2.8" /><path d="M8.4 11.4h4.2" /></>,
  file: <><path d="M4 2.6h5l3 3v7.8H4z" /><path d="M9 2.6v3h3" /></>,
  search: <><circle cx="7.2" cy="7.2" r="4.2" /><path d="m10.4 10.4 2.4 2.4" /></>,
  settings: <><circle cx="8" cy="8" r="2.2" /><path d="M8 2.2v1.4M8 12.4v1.4M2.2 8h1.4M12.4 8h1.4M3.9 3.9l1 1M11.1 11.1l1 1M12.1 3.9l-1 1M4.9 11.1l-1 1" /></>,
  home: <><path d="M2.6 7.3 8 2.8l5.4 4.5" /><path d="M4 6.6v6.1c0 .4.3.7.7.7h2.6V9.9h1.4v3.5h2.6c.4 0 .7-.3.7-.7V6.6" /></>,
  layers: <><path d="M8 2.6 13.6 5.5 8 8.4 2.4 5.5z" /><path d="m2.4 8.4 5.6 2.9 5.6-2.9" /><path d="m2.4 11.2 5.6 2.9 5.6-2.9" /></>,
  sun: <><circle cx="8" cy="8" r="3" /><path d="M8 1.8v1.1M8 13.1v1.1M1.8 8h1.1M13.1 8h1.1M3.6 3.6l.8.8M11.6 11.6l.8.8M12.4 3.6l-.8.8M4.4 11.6l-.8.8" /></>,
  moon: <path d="M12.8 9.6A5.2 5.2 0 0 1 6.4 3.2a5.2 5.2 0 1 0 6.4 6.4Z" />,
  check: <path d="m3.4 8.4 3 3 6.2-6.8" />,
  x: <path d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6" />,
  alert: <><path d="M8 2.8 14 13H2z" /><path d="M8 6.4v3.2M8 11.2v.6" /></>,
  shield: <><path d="M8 2.2 13.2 4v3.8c0 2.9-2.1 5-5.2 6-3.1-1-5.2-3.1-5.2-6V4z" /><path d="m5.9 8 1.5 1.5L10.3 6.6" /></>,
  copy: <><rect x="5.4" y="5.4" width="7.2" height="7.2" rx="1.4" /><path d="M10.6 5.4V4.2c0-.6-.5-1-1-1H4.2c-.6 0-1 .4-1 1v5.4c0 .6.4 1 1 1h1.2" /></>,
  external: <><path d="M9.4 2.8h3.8v3.8" /><path d="m13.2 2.8-5 5" /><path d="M11.8 9.2v3.4c0 .6-.4 1-1 1H3.9c-.6 0-1-.4-1-1V5.7c0-.6.4-1 1-1h3.4" /></>,
  sparkle: <path d="M8 1.9 9.2 6l4.1 1.2-4.1 1.2L8 12.5 6.8 8.4 2.7 7.2 6.8 6z" />,
  // 思考：灯泡轮廓，比四角星更贴合「推理过程」的语义
  thought: (
    <>
      <path d="M5.4 10.1a4.6 4.6 0 1 1 5.2 0v1.3c0 .5-.4.9-.9.9H6.3c-.5 0-.9-.4-.9-.9z" />
      <path d="M6.5 12.9v.5c0 .6.5 1 1 1h1c.6 0 1-.4 1-1v-.5" />
      <path d="M6.9 7.6c0-1.2 1-2.1 2.2-2.1" />
    </>
  ),
  // 拖动排序用的抓取把手
  grip: (
    <>
      <circle cx="6" cy="4.2" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="10" cy="4.2" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="6" cy="8" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="10" cy="8" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="6" cy="11.8" r="1.05" fill="currentColor" stroke="none" />
      <circle cx="10" cy="11.8" r="1.05" fill="currentColor" stroke="none" />
    </>
  ),
  cpu: <><rect x="4.2" y="4.2" width="7.6" height="7.6" rx="1.6" /><path d="M6.6 1.8v2.4M9.4 1.8v2.4M6.6 11.8v2.4M9.4 11.8v2.4M1.8 6.6h2.4M1.8 9.4h2.4M11.8 6.6h2.4M11.8 9.4h2.4" /></>,
  panel: <><rect x="2.4" y="2.8" width="11.2" height="10.4" rx="2" /><path d="M6.2 2.8v10.4" /></>,
  'arrow-right': <path d="M3 8h10M9.4 4.4 13 8l-3.6 3.6" />,
  monitor: (
    <>
      <rect x="2.2" y="3" width="11.6" height="7.4" rx="1.4" />
      <path d="M6 13h4M8 10.4V13" />
    </>
  ),
  refresh: <path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.8v2.6h-2.6" />,
  book: <><path d="M3 3.4h4.4c.9 0 1.6.7 1.6 1.6v7.6c0-.9-.7-1.6-1.6-1.6H3z" /><path d="M13 3.4H8.6c-.9 0-1.6.7-1.6 1.6v7.6c0-.9.7-1.6 1.6-1.6H13z" /></>,
  users: <><circle cx="6" cy="5.6" r="2.2" /><path d="M2.6 12.6c0-1.9 1.5-3.2 3.4-3.2s3.4 1.3 3.4 3.2" /><circle cx="11.4" cy="6.4" r="1.7" /><path d="M10.4 9.6c1.6 0 3 1.1 3 2.9" /></>,
  box: <><path d="M8 2.4 13.4 5v6L8 13.6 2.6 11V5z" /><path d="M2.6 5 8 7.6 13.4 5M8 7.6v6" /></>,
  plug: <><path d="M6.2 2.4v3M9.8 2.4v3" /><path d="M4.4 5.4h7.2v2.2a3.6 3.6 0 0 1-7.2 0z" /><path d="M8 11.2v2.4" /></>,
  info: <><circle cx="8" cy="8" r="5.6" /><path d="M8 7.2v4M8 4.9v.6" /></>,
  wrench: (
    <path d="M10.7 2.3a3.6 3.6 0 0 0-4.1 4.6l-3.8 3.8a1.7 1.7 0 0 0 2.4 2.4l3.8-3.8a3.6 3.6 0 0 0 4.6-4.1l-2 2-2-2z" />
  ),
  'git-branch': (
    <>
      <circle cx="4.2" cy="4" r="1.7" />
      <circle cx="4.2" cy="12" r="1.7" />
      <circle cx="11.8" cy="6" r="1.7" />
      <path d="M4.2 5.7v4.6M11.8 7.7v1.4c0 1.5-1.2 2.7-2.7 2.7H5.9" />
    </>
  ),
  clock: (
    <>
      <circle cx="8" cy="8" r="5.6" />
      <path d="M8 4.8V8l2.2 1.4" />
    </>
  ),
  database: (
    <>
      <ellipse cx="8" cy="4" rx="4.8" ry="1.9" />
      <path d="M3.2 4v4c0 1 2.1 1.9 4.8 1.9s4.8-.9 4.8-1.9V4" />
      <path d="M3.2 8v4c0 1 2.1 1.9 4.8 1.9s4.8-.9 4.8-1.9V8" />
    </>
  ),
  pencil: (
    <>
      <path d="M10.6 2.9l2.5 2.5-7.6 7.6-3.1.6.6-3.1z" />
      <path d="m9.6 3.9 2.5 2.5" />
    </>
  ),
  archive: (
    <>
      <rect x="2.6" y="3" width="10.8" height="2.7" rx="0.9" />
      <path d="M3.6 5.7v6.2c0 .6.4 1 1 1h6.8c.6 0 1-.4 1-1V5.7" />
      <path d="M6.6 8.4h2.8" />
    </>
  ),
  quote: (
    <>
      <path d="M6.1 5.4c-1.8 0-3.2 1.4-3.2 3.2 0 1.7 1.3 3.1 3 3.1.6 0 1.2-.2 1.6-.5-.3 1.3-1.3 2.3-2.7 2.6" />
      <path d="M13.2 5.4c-1.8 0-3.2 1.4-3.2 3.2 0 1.7 1.3 3.1 3 3.1.6 0 1.2-.2 1.6-.5-.3 1.3-1.3 2.3-2.7 2.6" />
    </>
  ),
  more: (
    <>
      <circle cx="4" cy="8" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="12" cy="8" r="1.15" fill="currentColor" stroke="none" />
    </>
  ),
  trash: (
    <>
      <path d="M3.2 4.6h9.6M6.2 2.6h3.6" />
      <path d="M5 4.6l.5 8.4h5l.5-8.4" />
      <path d="M6.8 7v3.6M9.2 7v3.6" />
    </>
  ),
  sliders: (
    <>
      <path d="M2.8 4.5h10.4M2.8 8h10.4M2.8 11.5h10.4" />
      <circle cx="6" cy="4.5" r="1.3" />
      <circle cx="10" cy="8" r="1.3" />
      <circle cx="5" cy="11.5" r="1.3" />
    </>
  ),
  // 模式：罗盘，表示可切换的工作方式预设
  mode: (
    <>
      <circle cx="8" cy="8" r="5.6" />
      <path d="M11.1 4.9 9.4 9.4 4.9 11.1 6.6 6.6z" fill="currentColor" stroke="none" />
    </>
  ),
  // 合并会话列表
  list: (
    <>
      <path d="M5.6 4.4h8M5.6 8h8M5.6 11.6h8" />
      <circle cx="2.9" cy="4.4" r="1" fill="currentColor" stroke="none" />
      <circle cx="2.9" cy="8" r="1" fill="currentColor" stroke="none" />
      <circle cx="2.9" cy="11.6" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  // 侧栏收起 / 展开：与 macOS 侧栏按钮同形
  sidebar: (
    <>
      <rect x="2.3" y="2.9" width="11.4" height="10.2" rx="2.3" />
      <path d="M6.5 2.9v10.2" />
      <path
        d="M6.5 3.4H4.7c-.8 0-1.4.6-1.4 1.4v6.4c0 .8.6 1.4 1.4 1.4h1.8z"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  gear: (
    <>
      <path
        d="M12.35 6.67 L14.25 6.90 L14.25 9.10 L12.35 9.33 L11.33 11.10 L12.08 12.86 L10.17 13.97 L9.02 12.43 L6.98 12.43 L5.83 13.97 L3.92 12.86 L4.67 11.10 L3.65 9.33 L1.75 9.10 L1.75 6.90 L3.65 6.67 L4.67 4.90 L3.92 3.14 L5.83 2.03 L6.98 3.57 L9.02 3.57 L10.17 2.03 L12.08 3.14 L11.33 4.90 Z"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <circle cx="8" cy="8" r="1.9" strokeWidth={1.5} />
    </>
  )
}

interface IconProps {
  name: keyof typeof paths | string
  size?: number
  className?: string
  style?: CSSProperties
}

export function Icon({ name, size = 16, className, style }: IconProps): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      className={className}
      style={style}
      aria-hidden="true"
      {...strokeProps}
    >
      {paths[name] ?? paths.file}
    </svg>
  )
}
