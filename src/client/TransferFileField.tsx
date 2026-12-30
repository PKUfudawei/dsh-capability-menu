import type { ChangeEvent } from 'react'

/** One aligned file picker shared by the two JSON import dialogs. */
export function TransferFileField({ id, label, fileName, emptyLabel, pasteLabel, textId, onChange }: {
  id: string
  label: string
  fileName: string
  emptyLabel: string
  pasteLabel: string
  textId: string
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
}) {
  return <div className="mc-transfer-file-row">
    <input hidden id={id} className="mc-transfer-file-input" type="file" accept=".json,application/json" onChange={onChange} />
    <label htmlFor={id} className="mc-transfer-file-button">{label}</label>
    <span className="mc-transfer-file-name" title={fileName || undefined}>{fileName || emptyLabel}</span>
    <label htmlFor={textId} className="mc-transfer-paste-label">{pasteLabel}</label>
  </div>
}
