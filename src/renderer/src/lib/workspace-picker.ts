/**
 * Web 版目录选择器的 Promise 桥：store / bridge 只负责发起请求，
 * 真正渲染由 WorkspacePicker 组件完成。
 */
export type WorkspacePickMode = 'workspace' | 'directory'

export type WorkspacePickRequest = {
  mode: WorkspacePickMode
  resolve: (path: string | null) => void
}

let current: WorkspacePickRequest | null = null
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function subscribeWorkspacePick(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getWorkspacePickRequest(): WorkspacePickRequest | null {
  return current
}

/** 同一时间只允许一个选择器，重复发起直接返回 null，避免 Promise 悬挂 */
export function pickPath(mode: WorkspacePickMode): Promise<string | null> {
  if (current) return Promise.resolve(null)
  return new Promise((resolve) => {
    current = { mode, resolve }
    emit()
  })
}

export function resolveWorkspacePick(path: string | null): void {
  const request = current
  current = null
  emit()
  request?.resolve(path)
}
