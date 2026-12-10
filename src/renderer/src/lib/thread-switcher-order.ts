/** Renderer-local MRU order for Ctrl+Tab, shared across windows through localStorage. */
const STORAGE_KEY = 'pi-harness:thread-switcher-order:v1'
export const THREAD_SWITCHER_ORDER_LIMIT = 100

export interface ThreadSwitcherEntry {
  key: string
  workspace: string
  file: string
  title: string
  contextLabel: string
}

/** Moves `key` to the front: opening a thread counts as use. */
export function touchThreadSwitcherOrder(order: readonly string[], key: string): readonly string[] {
  if (order[0] === key) return order
  return [key, ...order.filter((item) => item !== key)].slice(0, THREAD_SWITCHER_ORDER_LIMIT)
}

/**
 * Lists threads most recently used first. Threads never opened since tracking
 * began follow in sidebar recency order.
 */
export function orderThreadSwitcherEntries(
  recencyOrder: readonly ThreadSwitcherEntry[],
  order: readonly string[]
): readonly ThreadSwitcherEntry[] {
  const rank = new Map(order.map((key, index) => [key, index] as const))
  const used: ThreadSwitcherEntry[] = []
  const unused: ThreadSwitcherEntry[] = []
  for (const entry of recencyOrder) {
    if (rank.has(entry.key)) used.push(entry)
    else unused.push(entry)
  }
  used.sort((left, right) => (rank.get(left.key) ?? 0) - (rank.get(right.key) ?? 0))
  return [...used, ...unused]
}

export function loadThreadSwitcherOrder(): readonly string[] {
  let raw: string | null = null
  try {
    raw = globalThis.localStorage?.getItem(STORAGE_KEY) ?? null
  } catch {
    return []
  }
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed
        .filter((entry): entry is string => typeof entry === 'string')
        .slice(0, THREAD_SWITCHER_ORDER_LIMIT)
    }
  } catch {
    // fall through to an empty order
  }
  return []
}

export function saveThreadSwitcherOrder(order: readonly string[]): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(order))
  } catch {
    // localStorage unavailable; skip persistence
  }
}

/** Records that a thread was opened; used by the store without importing UI. */
export function rememberThreadUse(key: string): void {
  const order = loadThreadSwitcherOrder()
  const next = touchThreadSwitcherOrder(order, key)
  if (next !== order) saveThreadSwitcherOrder(next)
}
