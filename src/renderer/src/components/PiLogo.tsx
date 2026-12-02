import type { ReactElement } from 'react'

/** pi 官方 logo；颜色跟随 currentColor，浅色/深色主题都能看清 */
export function PiLogo({ size = 24 }: { size?: number }): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 800 800"
      aria-label="Pi"
      role="img"
      fill="currentColor"
    >
      <path d="M165.29 165.29H517.36V400H400V282.65H165.29Z" />
      <path d="M165.29 282.65H282.65V400H400V517.36H282.65V634.72H165.29Z" />
      <path d="M517.36 400H634.72V634.72H517.36Z" />
    </svg>
  )
}
