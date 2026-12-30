import { presetDisplayText } from '@deepseek-ai/dsh-agent-preset-registry/display'
// Runtime display helpers and declaration types have separate SDK exports.
import type { BuiltInPresetCopyKey, PresetDisplaySource } from '@deepseek-ai/dsh-agent-preset-registry/types'

/** Read-only host names. Policy identity always remains the original preset id. */
export class ModeNames {
  private rows = new Map<string, PresetDisplaySource>()
  private listeners = new Set<() => void>()
  private version = 0
  private loading: Promise<void> | undefined
  status: 'idle' | 'loading' | 'ready' | 'error' = 'idle'
  private notify() { this.version++; for (const listener of this.listeners) listener() }
  constructor(private read: () => Promise<readonly PresetDisplaySource[]>, private t: (key: BuiltInPresetCopyKey) => string) {}
  getSnapshot = (): number => this.version
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  get ids(): string[] {
    return [...this.rows.keys()]
  }
  name = (id: string): string => {
    const row = this.rows.get(id)
    // Like DSH's session label, do not guess whether an unloaded id is built-in.
    return row ? presetDisplayText(row, this.t).name || id : id
  }
  load = (): Promise<void> => {
    if (this.loading) return this.loading
    this.status = 'loading'
    this.notify()
    this.loading = this.read().then(rows => {
      this.rows = new Map(rows.map(row => [row.id, row]))
      this.status = 'ready'
      this.notify()
    }).catch(error => { this.status = 'error'; this.notify(); console.warn('[capability-menu] mode names unavailable:', error) })
      .finally(() => { this.loading = undefined })
    return this.loading
  }
}
