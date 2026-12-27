import * as ClientUiPrimitives from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactElement } from 'react'
import { createContext, useContext } from 'react'
import type { CapabilityKey, CapabilitySectionInjected } from './capability-ui.ts'
import { SHARED_POLICY } from '../policy-defaults.ts'

export const CAPABILITY_TIERS = ['resident', 'on-demand', 'disabled'] as const

export type CapabilityTier = (typeof CAPABILITY_TIERS)[number]

/** Click-cycle order on machine values (displayed as On-demand → Disabled → Resident). */
export const NEXT_TIER: Record<CapabilityTier, CapabilityTier> = {
  'on-demand': 'disabled',
  disabled: 'resident',
  resident: 'on-demand',
}

/** i18n keys for the short display labels, keyed by the machine class value. */
export const TIER_LABEL_KEYS: Record<CapabilityTier, CapabilityKey> = {
  resident: 'residentShort',
  'on-demand': 'onDemandShort',
  disabled: 'disabledShort',
}

type ChevronIcon = (props: { size?: number; className?: string }) => ReactElement

const chevronIcons = ClientUiPrimitives as unknown as {
  IconTriangleRightFillMedium?: ChevronIcon
  IconTriangleRightFill14?: ChevronIcon
}

export const IconTriangleRightFill: ChevronIcon = (chevronIcons.IconTriangleRightFillMedium ??
  chevronIcons.IconTriangleRightFill14)!

/**
 * Which build of the plugin is on screen. Several rounds of "is my profile
 * running the version I just installed?" had to be answered by grepping
 * `node_modules`, because the panel said nothing about itself. The value is
 * inlined by `tsdown` (see `src/client/env.d.ts`).
 */
export const PLUGIN_VERSION = __CAPABILITY_MENU_VERSION__

export const PLUGIN_TITLE = `capability-menu v${PLUGIN_VERSION}`

/**
 * dsh's skill source labels, shown on rows this plugin cannot edit — so "why is
 * there no 编辑 button" has a visible answer. Labels that name one directory are
 * shown as that path; the rest name a category and go through the dictionary, so
 * none of dsh's internal labels (`custom`, `bundled`, …) reach the operator raw.
 */
const SOURCE_PATHS: Record<string, string> = {
  'user-dsh': '~/.dsh/skills',
  'user-agents': '~/.agents/skills',
  'project-dsh': '<project>/.dsh/skills',
  'project-agents': '<project>/.agents/skills',
}

/** Source labels that name no single directory; shown via `t`. */
const SOURCE_LABEL_KEYS: Partial<Record<string, CapabilityKey>> = {
  custom: 'sourceCustom',
  bundled: 'sourceBundled',
}

/** How to name a skill's source root on a row we cannot manage. */
export function sourceLabel(
  source: string | undefined,
  t: (key: CapabilityKey, params?: Record<string, unknown>) => string,
): string {
  if (source === undefined) return t('skillUnmanaged')
  const path = SOURCE_PATHS[source]
  if (path !== undefined) return path
  const key = SOURCE_LABEL_KEYS[source]
  return key === undefined ? source : t(key)
}

interface CapabilityModeView {
  preset: string
  modeName(id: string): string
  revision: number
  t: CapabilitySectionInjected['t']
  inherit?(id: string, kind: 'tools' | 'skills'): void
}

export const CapabilityModeContext = createContext<CapabilityModeView | null>(null)

export function PolicyChoiceControl({
  disabled,
  tier,
  onCycle,
  id,
  kind,
  source,
}: {
  disabled?: boolean
  tier: CapabilityTier
  onCycle?(): void
  id?: string
  kind?: 'tools' | 'skills'
  source?: string
}): ReactElement | null {
  const scope = useContext(CapabilityModeContext)
  if (!scope) return null
  if (tier) {
    return (
      <span
        className="mc-policy-control"
        onClick={event => event.stopPropagation()}
        onKeyDown={event => event.stopPropagation()}
      >
        <button
          type="button"
          className={`mc-count mc-count--${tier}`}
          disabled={disabled}
          title={scope.t('cycleHint')}
          aria-label={`${scope.t(TIER_LABEL_KEYS[tier])} · ${scope.t('cycleHint')}`}
          onClick={onCycle}
        >
          <span className={`mc-dot mc-dot--${tier}`} aria-hidden="true" />
          {scope.t(TIER_LABEL_KEYS[tier])}
        </button>
        {source && <span className="mc-source">{scope.t(source === 'shared' ? 'sharedSource' : source === 'default' ? 'defaultSource' : source === 'legacy' ? 'legacySource' : 'modeSource')}</span>}
        {id && kind && scope.inherit && !disabled && source !== 'default' && (scope.preset === SHARED_POLICY || source !== 'shared') && (
          <button type="button" className="mc-catalog-btn" onClick={() => scope.inherit!(id, kind)}>
            {scope.t(scope.preset === SHARED_POLICY ? 'restoreDefault' : 'restoreInheritance')}
          </button>
        )}
      </span>
    )
  }
  return null
}
