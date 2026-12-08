export function absolutePreviewPath(
  filePath: string,
  workspaceRoot?: string | null
): string {
  if (filePath.startsWith('/') || /^[a-z]:[\\/]/i.test(filePath)) return filePath
  if (!workspaceRoot) return filePath
  return `${workspaceRoot.replace(/[\\/]+$/, '')}/${filePath.replace(/^[\\/]+/, '')}`
}

export function isHtmlPreviewPath(path: string): boolean {
  return /\.(html?|xhtml)$/i.test(path)
}

/** 在 Web 端同步打开新标签页，避免异步获取预览地址后触发弹窗拦截。 */
export function openWebHtmlPreview(
  path: string,
  workspaceRoot?: string | null
): boolean {
  if (window.pi.runtime !== 'web' || !isHtmlPreviewPath(path)) return false

  const endpoint = new URL('/api/html-preview', window.location.href)
  endpoint.searchParams.set('path', absolutePreviewPath(path, workspaceRoot))

  const previewWindow = window.open('', '_blank')
  if (!previewWindow) return false

  previewWindow.opener = null
  previewWindow.location.replace(endpoint)
  return true
}
