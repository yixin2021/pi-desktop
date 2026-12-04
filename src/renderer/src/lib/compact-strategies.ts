import type { CompactStrategy } from '../../../shared/protocol'

export const COMPACT_STRATEGIES: ReadonlyArray<{
  id: CompactStrategy
  label: string
  hint: string
}> = [
  { id: 'balanced', label: '均衡', hint: '保留目标、约束、决策与未完成任务' },
  { id: 'decisions', label: '决策优先', hint: '重点保留架构决策与明确要求' },
  { id: 'code', label: '代码优先', hint: '重点保留路径、符号、命令与错误' },
  { id: 'recent', label: '最近优先', hint: '更早内容只保留结论' }
]
