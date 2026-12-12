/**
 * 会话通道：一个项目可以同时挂多条通道，每条通道跑一个会话。
 *
 * 之所以要抽出来，是因为「打开会话」不能再看「当前项目是不是正在运行」——
 * 那条限制会让用户在等一个会话跑完之前无法看别的会话。现在打开会话只需
 * 决定它落在哪条通道上：已经挂着就切过去（后台继续跑），没挂就新开一条。
 */

export interface ChannelSliceLike {
  workspace: string
  session: { file: string | null; id: string } | null
  streaming: boolean
}

export interface ChannelPlan {
  /** 要落到哪条通道上 */
  channel: string
  /** 这条通道是不是新开的（需要先 init host） */
  created: boolean
  /** 该会话是不是已经在后台跑着 */
  running: boolean
}

/** 会话键：工作区 + 会话文件，侧栏与会话通道映射都用它 */
export function channelSessionKey(workspace: string, file: string | null | undefined): string {
  return `${workspace}\u0000${file ?? ''}`
}

/**
 * 决定打开某个会话时应该用哪条通道。
 *
 * @param workspace      会话所属项目
 * @param file           要打开的会话文件
 * @param slices         现有通道切片
 * @param sessionChannels 会话键 -> 通道
 * @param allocate       新通道的键（只在需要时调用一次）
 */
export function planSessionChannel(
  workspace: string,
  file: string,
  slices: Record<string, ChannelSliceLike>,
  sessionChannels: Record<string, string>,
  allocate: () => string
): ChannelPlan {
  const key = channelSessionKey(workspace, file)
  const mapped = sessionChannels[key]
  if (mapped && slices[mapped]) {
    return { channel: mapped, created: false, running: slices[mapped].streaming === true }
  }
  // 没登记过映射但某条通道正好停在这个会话上：复用它，避免重复开 host
  for (const [channel, slice] of Object.entries(slices)) {
    if (slice.workspace !== workspace) continue
    if ((slice.session?.file ?? null) === file) {
      return { channel, created: false, running: slice.streaming === true }
    }
  }
  return { channel: allocate(), created: true, running: false }
}

/** 某个工作区当前打开的全部通道 */
export function channelsOf(slices: Record<string, ChannelSliceLike>, workspace: string): string[] {
  return Object.entries(slices)
    .filter(([, slice]) => slice.workspace === workspace)
    .map(([channel]) => channel)
}

/**
 * 当前显示哪条通道：优先用户最近点开的那条，否则回退到第一条。
 * 一条都没有时返回 null（调用方据此新建）。
 */
export function resolveActiveChannel(
  slices: Record<string, ChannelSliceLike>,
  activeChannels: Record<string, string>,
  workspace: string | null
): string | null {
  if (!workspace) return null
  const pinned = activeChannels[workspace]
  if (pinned && slices[pinned]?.workspace === workspace) return pinned
  return channelsOf(slices, workspace)[0] ?? null
}

/**
 * 挑出可以回收的通道：不回收当前显示的、也不回收还在跑的那条。
 * 每个会话一个 host 进程，只开不关内存会只涨不落。
 */
export function pickRecyclableChannels(
  slices: Record<string, ChannelSliceLike>,
  workspace: string,
  current: string | null,
  usedAt: Record<string, number>,
  limit: number
): string[] {
  const owned = Object.keys(slices).filter((channel) => slices[channel]?.workspace === workspace)
  if (owned.length <= limit) return []
  const candidates = owned
    .filter((channel) => channel !== current && slices[channel]?.streaming !== true)
    .sort((a, b) => (usedAt[a] ?? 0) - (usedAt[b] ?? 0))
  // 超出的数量要按「还能回收的通道」算：当前会话和正在跑的会被保留，
  // 用 owned.length 直接减 limit 会把它们也算进可回收里，多关一条。
  return candidates.slice(0, Math.max(0, owned.length - limit))
}
