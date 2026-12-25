import type { BridgeApi } from './index'

declare global {
  interface Window {
    starbridge: BridgeApi
  }
}

export {}
