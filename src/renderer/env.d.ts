import type { PiBridge } from '../shared/protocol'

declare global {
  interface Window {
    pi: PiBridge
  }
}

export {}
