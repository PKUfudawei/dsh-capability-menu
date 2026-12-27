import { useEffect, useRef, useState } from 'react'
import type { SkillSyncPreview } from '../policy-defaults.ts'
import type { CapabilitySectionInjected } from './capability-ui.ts'
import { unwrapMessage, type CapabilityPolicyRemote } from './catalog-client.ts'
import type { ModeNames } from './mode-names.ts'
import type { PresetPolicySaves } from './preset-policy-saves.ts'

export function SkillSyncDialog({ remote, source, modeNames, saves, t }: {
  remote: CapabilityPolicyRemote; source: string; modeNames: ModeNames; saves: PresetPolicySaves; t: CapabilitySectionInjected['t']
}) {
  const [open, setOpen] = useState(false)
  const [targets, setTargets] = useState<string[]>([])
  const [preview, setPreview] = useState<SkillSyncPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (open) dialog.current?.showModal() }, [open])
  if (!remote.previewSkillSync || !remote.syncSkills) return null
  const ids = modeNames.ids.filter(id => id !== source)
  const run = async (confirm: boolean) => {
    setBusy(true); setError('')
    try {
      await saves.flush()
      if (saves.dirty || saves.failures.length) throw new Error(t('syncSaveFirst'))
      if (confirm && preview) {
        unwrapMessage(await remote.syncSkills!(source, targets, preview.revision))
        setDone(true); setOpen(false)
      } else setPreview(unwrapMessage(await remote.previewSkillSync!(source, targets)))
    } catch (error) { setError(String(error)); setPreview(null) }
    finally { setBusy(false) }
  }
  return <>
    <div className="mc-heading-actions"><button type="button" className="mc-text-btn" onClick={() => { setOpen(true); setTargets([]); setPreview(null); setError(''); setDone(false) }}>{t('syncSkills')}</button>{done && <span role="status">{t('syncComplete')}</span>}</div>
    {open && <dialog ref={dialog} className="mc-sync-dialog" aria-labelledby="mc-sync-title" onCancel={event => { if (busy) event.preventDefault(); else setOpen(false) }}>
      <h2 id="mc-sync-title">{t('syncSkills')}</h2>
      <p>{t('syncHelp', { mode: modeNames.name(source) })}</p>
      <fieldset disabled={busy}>
        <legend>{t('syncTargets')}</legend>
        <label><input type="checkbox" checked={ids.length > 0 && targets.length === ids.length} onChange={event => { setTargets(event.target.checked ? ids : []); setPreview(null) }} />{t('syncAll')}</label>
        {ids.map(id => <label key={id}><input type="checkbox" checked={targets.includes(id)} onChange={event => { setTargets(event.target.checked ? [...targets, id] : targets.filter(value => value !== id)); setPreview(null) }} />{modeNames.name(id)}</label>)}
      </fieldset>
      {preview && <div>{preview.targets.map(row => <details key={row.preset} open>
        <summary>{modeNames.name(row.preset)} — {t('syncCounts', { resident: row.counts.resident, demand: row.counts['on-demand'], disabled: row.counts.disabled, changed: row.changes.filter(change => change.before !== change.after).length })}</summary>
        <ul>{row.changes.filter(change => change.before !== change.after).map(change => <li key={change.id}>{change.id}: {t(change.before)} → {t(change.after)}</li>)}</ul>
        {row.skipped.length > 0 && <p>{t('syncSkipped', { names: row.skipped.join(', ') })}</p>}
      </details>)}</div>}
      {error && <p className="mc-error" role="alert">{error}</p>}
      <div className="mc-heading-actions"><button type="button" disabled={busy} onClick={() => setOpen(false)}>{t('previewClose')}</button><button type="button" disabled={busy || targets.length === 0} onClick={() => void run(preview !== null)}>{t(preview ? 'syncConfirm' : 'syncPreview')}</button></div>
    </dialog>}
  </>
}
