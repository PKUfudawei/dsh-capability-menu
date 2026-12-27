import { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { CapabilityModeContext, NEXT_TIER, type CapabilityTier } from './capability-controls.tsx'
import type { CapabilitySectionProps, CapabilityViewState } from './capability-ui.ts'
import type { CapabilityPolicyRemote } from './catalog-client.ts'
import { loadSnapshot, unwrap, waitForMcpTools, withTransientRetry } from './catalog-client.ts'
import {
  POLL_SAMPLE_TIMEOUT_MS,
  canRevalidate,
  pollDelayMs,
  versionChanged,
  withDeadline,
  type RevalidateGate,
} from './revalidate.ts'

/**
 * Whether the document is visible. A hidden settings tab does no polling and
 * takes no re-reads; coming back is itself a revalidation trigger.
 */
function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const update = (): void => setVisible(document.visibilityState !== 'hidden')
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  return visible
}

/** Own catalog reads, optimistic tier edits, and revalidation for one mounted mode. */
export function useCapabilityCatalog(
  props: Omit<CapabilitySectionProps, 'remoteMount'> & { remote: CapabilityPolicyRemote },
) {
  const { remote, t, subscribeSignals } = props
  const scopeView = useContext(CapabilityModeContext)
  const [state, setState] = useState<CapabilityViewState>(() => {
    return { status: 'loading' }
  })
  const stateRef = useRef(state)
  const expectedTiers = useRef(new Map<string, CapabilityTier>())
  stateRef.current = state
  const alive = useRef(true)
  const saveQueue = props.policySaves.forPreset(scopeView!.preset)
  useSyncExternalStore(props.policySaves.subscribe, props.policySaves.getSnapshot, props.policySaves.getSnapshot)
  const busy = saveQueue.dirty
  const [notice, setNotice] = useState<string | null>(null)
  const [diagnostics, setDiagnostics] = useState<import('./catalog-client.ts').CapabilityDiagnostics | null>(null)
  const [retryMcp, setRetryMcp] = useState<string | null>(null)
  const queuedMcpRefresh = useRef<string | null>(null)
  const [openServers, setOpenServers] = useState<ReadonlySet<string>>(new Set())
  const [activeTab, setActiveTab] = useState<'tools' | 'skills'>('tools')
  const readGeneration = useRef(0)

  const reload = useCallback(async () => {
    const generation = ++readGeneration.current
    const saveVersion = props.policySaves.getSnapshot()
    try {
      const revision = saveQueue.revision
      const snapshot = await loadSnapshot(remote)
      if (
        !alive.current ||
        generation !== readGeneration.current ||
        saveVersion !== props.policySaves.getSnapshot() ||
        revision !== saveQueue.revision
      )
        return
      if (saveQueue.dirty) {
        const pending = new Map(saveQueue.choices.filter(choice => choice.tier !== null).map(choice => [choice.id, choice.tier!]))
        stateRef.current = {
          status: 'ready',
          snapshot: {
            ...snapshot,
            rows: snapshot.rows.map(row =>
              pending.has(row.id) ? { ...row, class: pending.get(row.id)!, classLabel: undefined } : row,
            ),
          },
        }
        setState(stateRef.current)
        return
      }
      const overridden = snapshot.rows.filter(
        row => expectedTiers.current.has(row.id) && expectedTiers.current.get(row.id) !== row.class,
      )
      if (expectedTiers.current.size) {
        setNotice(overridden.length ? t('cycleOverridden', { count: overridden.length }) : null)
        expectedTiers.current.clear()
      }
      stateRef.current = { status: 'ready', snapshot }
      setState(stateRef.current)
    } catch (e) {
      // A stale list beats a blank panel: if rows are already on screen, keep
      // them and report the failed revalidate instead of replacing everything
      // with an error (the most common cause is the carrier dying, which the
      // reconnect signal and the version poll both recover from).
      if (!alive.current || generation !== readGeneration.current || saveVersion !== props.policySaves.getSnapshot())
        return
      setState(prev => (prev.status === 'ready' ? prev : { status: 'error', message: String(e) }))
      setNotice(String(e))
    }
  }, [remote, saveQueue, t, props.policySaves])

  useEffect(() => {
    void reload()
  }, [reload, scopeView?.revision])

  useEffect(() => {
    if (remote.getDiagnostics === undefined) return
    let cancelled = false
    void remote
      .getDiagnostics()
      .then(result => {
        if (!cancelled && result.ok) setDiagnostics(result.value)
      })
      .catch(error => {
        console.warn('[capability-menu] diagnostics unavailable:', error)
      })
    return () => {
      cancelled = true
    }
  }, [remote])

  const [refreshing, setRefreshing] = useState(false)

  /**
   * Rebuild the host catalog, then re-read the classification list. Used after
   * registering a new source so the list reflects it without waiting for the
   * scheduler's debounce window.
   */
  const refreshCatalog = useCallback(async () => {
    if (refreshing || saveQueue.dirty) return
    setRefreshing(true)
    setRetryMcp(null)
    try {
      if (remote !== undefined)
        await withTransientRetry(async () => unwrap(await remote.refresh(), 'capabilityPolicy.refresh'))
      await reload()
      if (remote.getDiagnostics !== undefined) {
        const result = unwrap(await remote.getDiagnostics(), 'capabilityPolicy.getDiagnostics')
        setDiagnostics(result)
      }
      setNotice(null)
    } catch (e) {
      console.error('[capability-menu] refresh failed:', e)
      setNotice(t('refreshFailed'))
    } finally {
      setRefreshing(false)
    }
  }, [refreshing, remote, reload, t, saveQueue])

  /**
   * A new MCP row is persisted before dsh applies it and registers its tools.
   * Wait for that asynchronous host reload instead of taking one snapshot too
   * early and requiring the operator to leave and reopen this settings page.
   */
  const refreshRegisteredMcp = useCallback(
    async (serverName: string) => {
      if (refreshing) {
        queuedMcpRefresh.current = serverName
        return
      }
      if (remote === undefined) return
      setRefreshing(true)
      setRetryMcp(null)
      try {
        await withTransientRetry(async () => unwrap(await remote.refresh(), 'capabilityPolicy.refresh'))
        const delays = [250, 500, 750, 1_000, 1_000, 1_000, 1_000, 1_000, 1_000]
        const snapshot = await waitForMcpTools(remote, serverName, delays)
        if (snapshot !== undefined && !saveQueue.dirty) {
          setState({ status: 'ready', snapshot })
          setNotice(null)
          setRetryMcp(null)
        } else {
          // Keep the last known-good list while the newly registered
          // server is still connecting; a later tools/change signal can refresh it.
          setNotice(t('mcpToolsPending', { name: serverName }))
          setRetryMcp(serverName)
        }
      } catch (e) {
        console.error('[capability-menu] MCP refresh failed:', e)
        setNotice(t('refreshFailed'))
        setRetryMcp(serverName)
      } finally {
        setRefreshing(false)
      }
    },
    [refreshing, remote, t, saveQueue],
  )

  useEffect(() => {
    if (refreshing || queuedMcpRefresh.current === null) return
    const serverName = queuedMcpRefresh.current
    queuedMcpRefresh.current = null
    void refreshRegisteredMcp(serverName)
  }, [refreshing, refreshRegisteredMcp])

  const toggleServer = useCallback((server: string) => {
    setOpenServers(prev => {
      const next = new Set(prev)
      if (next.has(server)) next.delete(server)
      else next.add(server)
      return next
    })
  }, [])

  // ── Keeping the list fresh without a 刷新 button ─────────────────────────
  //
  // Four things can make what is on screen stale, and they are not the same
  // kind of event. A settings edit or a reconnect means the *host* may not have
  // reindexed yet, so those go through `refreshCatalog()` (rebuild, wait for it
  // to converge, then re-read) — the scheduler debounces `tools/change` /
  // `skills/change` by 200ms, so a bare re-read on the signal would read the
  // pre-rebuild catalog. A moved version number means the rebuild already
  // finished, so a plain `reload()` is enough.
  const visible = useDocumentVisible()
  const [pendingSignal, setPendingSignal] = useState(false)
  const seenVersion = useRef<number | undefined>(undefined)
  const pollFailures = useRef(0)
  // Read by the subscription callback, which is created once and must not be
  // re-created (that would re-subscribe on every keystroke in the filter box).
  const gate = useRef<RevalidateGate>({ visible: true, ready: false, busy: false, rebuilding: false })
  useEffect(() => {
    gate.current = { visible, ready: state.status === 'ready', busy, rebuilding: refreshing }
  })

  /**
   * A signal that the host catalog may have moved. Runs now when the page is
   * idle; otherwise parks until it is, so a signal that lands mid-click is
   * never dropped (and never repaints the row under the cursor).
   */
  const onExternalSignal = useCallback(() => {
    if (canRevalidate(gate.current)) void refreshCatalog()
    else setPendingSignal(true)
  }, [refreshCatalog])

  useEffect(() => {
    const dispose = subscribeSignals(onExternalSignal)
    return dispose
  }, [subscribeSignals, onExternalSignal])

  // The parked signal, flushed as soon as the page can take it.
  useEffect(() => {
    if (!pendingSignal) return
    if (!canRevalidate({ visible, ready: state.status === 'ready', busy, rebuilding: refreshing })) return
    setPendingSignal(false)
    void refreshCatalog()
  }, [pendingSignal, visible, state.status, busy, refreshing, refreshCatalog])

  // The one change nothing on the wire announces: a file dropped into an
  // already-registered skill directory reindexes the host through `skills/change`,
  // which is not in the forwarded-event allowlist. So ask for a cheap version
  // number and only re-read when it moves. Sampling restarts whenever this
  // effect does — mount, becoming visible, and going idle again — which is
  // exactly when a fresh answer is worth having.
  useEffect(() => {
    if (!visible || state.status !== 'ready' || busy || refreshing) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const tick = async (): Promise<void> => {
      try {
        // Bounded: a carrier that accepts the call and then goes quiet must end
        // up on the same retry path as one that refuses it, or the poll simply
        // stops for as long as the page stays visible and idle.
        const sampled = withDeadline(remote.catalogVersion(), POLL_SAMPLE_TIMEOUT_MS)
        const version = unwrap(await sampled, 'capabilityPolicy.catalogVersion')
        pollFailures.current = 0
        if (versionChanged(seenVersion.current, version)) {
          seenVersion.current = version
          await reload()
        }
      } catch {
        // A dead carrier is the expected failure here; reload() already keeps
        // the stale list and reports it. Back off instead of hammering.
        pollFailures.current += 1
      }
      if (!stopped) timer = setTimeout(() => void tick(), pollDelayMs(pollFailures.current))
    }
    timer = setTimeout(() => void tick(), 0)
    return () => {
      stopped = true
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [visible, state.status, busy, refreshing, remote, reload])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      void saveQueue.flush()
    }
  }, [saveQueue])

  useEffect(() => {
    if (!busy && saveQueue.revision > 0) void reload()
  }, [busy, saveQueue, reload])

  const cycleClass = useCallback(
    (ids: readonly string[], kind: 'tool' | 'skill') => {
      const current = stateRef.current
      if (!ids.length || current.status !== 'ready') return
      const changes = ids.flatMap(id => {
        const row = current.snapshot.rows.find(row => row.id === id)
        return row && !row.mandatory
          ? [
              {
                kind: kind === 'skill' ? ('skills' as const) : ('tools' as const),
                id,
                tier: NEXT_TIER[row.class as CapabilityTier],
              },
            ]
          : []
      })
      if (!changes.length) return
      const tiers = new Map(changes.map(change => [change.id, change.tier]))
      for (const change of changes) expectedTiers.current.set(change.id, change.tier)
      stateRef.current = {
        status: 'ready',
        snapshot: {
          ...current.snapshot,
          rows: current.snapshot.rows.map(row =>
            tiers.has(row.id) ? { ...row, class: tiers.get(row.id)!, classLabel: undefined } : row,
          ),
        },
      }
      setState(stateRef.current)
      saveQueue.enqueue(changes)
    },
    [saveQueue],
  )

  return {
    remote,
    t,
    state,
    busy,
    saveQueue,
    notice,
    retryMcp,
    refreshing,
    refreshRegisteredMcp,
    reload,
    diagnostics,
    openServers,
    activeTab,
    setActiveTab,
    toggleServer,
    cycleClass,
    refreshCatalog,
    setNotice,
  }
}
