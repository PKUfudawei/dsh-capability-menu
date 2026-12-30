import type { ChangeEvent } from 'react'

/** One aligned file picker shared by the two JSON import dialogs. */
export function TransferFileField({ id, label, fileName, emptyLabel, onChange }: {
  id: string
  label: string
  fileName: string
  emptyLabel: string
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
}) {
  return <div className="mc-transfer-file-row">
    <input id={id} className="mc-transfer-file-input" type="file" accept=".json,application/json" onChange={onChange} />
    <label htmlFor={id} className="mc-transfer-file-button">{label}</label>
    <span className="mc-transfer-file-name" title={fileName || undefined}>{fileName || emptyLabel}</span>
  </div>
}
