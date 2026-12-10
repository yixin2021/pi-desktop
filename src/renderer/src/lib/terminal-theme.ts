import type { ITheme } from '@xterm/xterm'

/**
 * xterm cannot read CSS custom properties directly: it needs concrete colors
 * for its canvas renderer. Resolve the app tokens through a temporary element
 * so the terminal follows both themes without duplicating the palette here.
 */
function colorOf(token: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback
  const probe = document.createElement('span')
  probe.style.cssText = `position:fixed;left:-9999px;top:-9999px;color:var(${token})`
  document.body.appendChild(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  return color && color !== 'rgba(0, 0, 0, 0)' ? color : fallback
}

const LIGHT_ANSI: Pick<
  ITheme,
  | 'black'
  | 'red'
  | 'green'
  | 'yellow'
  | 'blue'
  | 'magenta'
  | 'cyan'
  | 'white'
  | 'brightBlack'
  | 'brightRed'
  | 'brightGreen'
  | 'brightYellow'
  | 'brightBlue'
  | 'brightMagenta'
  | 'brightCyan'
  | 'brightWhite'
> = {
  black: '#0f1115',
  red: '#b42318',
  green: '#16794a',
  yellow: '#8a5a00',
  blue: '#245bce',
  magenta: '#7a3bb5',
  cyan: '#0e7490',
  white: '#5e6673',
  brightBlack: '#5e6673',
  brightRed: '#d92d20',
  brightGreen: '#1a9e5f',
  brightYellow: '#b7791f',
  brightBlue: '#3b82f6',
  brightMagenta: '#a855f7',
  brightCyan: '#06b6d4',
  brightWhite: '#1a1a1a'
}

const DARK_ANSI: typeof LIGHT_ANSI = {
  black: '#2b2b2b',
  red: '#ff7b72',
  green: '#7ee787',
  yellow: '#e3b341',
  blue: '#79c0ff',
  magenta: '#d2a8ff',
  cyan: '#76e3ea',
  white: '#c9d1d9',
  brightBlack: '#6e7681',
  brightRed: '#ffa198',
  brightGreen: '#aff5b4',
  brightYellow: '#f2cc60',
  brightBlue: '#a5d6ff',
  brightMagenta: '#e2c5ff',
  brightCyan: '#b3f0ff',
  brightWhite: '#f0f6fc'
}

/** Resolve the current app theme into an xterm theme. */
export function terminalTheme(): ITheme {
  const dark = document.documentElement.dataset.theme === 'dark'
  const ansi = dark ? DARK_ANSI : LIGHT_ANSI
  return {
    ...ansi,
    background: colorOf('--sidebar-fill', dark ? '#202020' : '#f5f5f5'),
    foreground: colorOf('--label-1', dark ? '#f9fafb' : '#0f1115'),
    cursor: colorOf('--label-1', dark ? '#f9fafb' : '#0f1115'),
    cursorAccent: colorOf('--sidebar-fill', dark ? '#202020' : '#f5f5f5'),
    selectionBackground: dark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(0, 0, 0, 0.14)'
  }
}

/** The app writes the chosen code font into --font-mono. xterm needs the resolved stack. */
export function terminalFontFamily(): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim()
  return value || 'ui-monospace, monospace'
}
