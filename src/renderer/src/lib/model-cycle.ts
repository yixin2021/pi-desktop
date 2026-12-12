import type { ModelInfo } from '../../../shared/protocol'

/** 在启用模型列表里循环；当前模型不在列表时从第一个开始。 */
export function nextModel(
  models: ModelInfo[],
  current: ModelInfo | null | undefined,
  direction: 1 | -1 = 1
): ModelInfo | null {
  if (models.length === 0) return null
  const index = models.findIndex(
    (model) => model.provider === current?.provider && model.id === current.id
  )
  const nextIndex = index < 0 ? 0 : (index + direction + models.length) % models.length
  return models[nextIndex] ?? null
}
