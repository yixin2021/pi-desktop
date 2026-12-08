/** 目录浏览结果：Web 版用它替代系统原生目录选择框 */
export type DirectoryEntry = { name: string; path: string }

export type DirectoryListing = {
  path: string
  parent: string | null
  home: string
  places: DirectoryEntry[]
  entries: DirectoryEntry[]
}

type ListingResponse = DirectoryListing & { ok?: boolean; error?: string }

export async function browseDirectories(path?: string): Promise<DirectoryListing> {
  const response = await fetch('/api/fs/list', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: path ?? '' })
  })
  if (!response.ok) {
    throw new Error(`读取目录失败（HTTP ${response.status}）`)
  }
  const data = (await response.json()) as ListingResponse
  if (data.ok === false) {
    throw new Error(data.error ?? '读取目录失败')
  }
  return data
}
