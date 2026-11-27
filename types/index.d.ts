export type Biome = 'camp' | 'overworld' | 'dungeon' | 'forge' | 'city' | 'boss'
export type Window = { pct: number; resetsAt?: string }
export type Limits = { five: Window | null; week: Window | null }

declare module 'claude-code' {
  interface PluginState {
    'pixel-quest': { biome: Biome; limits: Limits }
  }
}
