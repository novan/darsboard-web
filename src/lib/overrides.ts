import type { SubmitFunction } from 'react-router'
import type { StatusCell, StatusLevel } from './api'
import { statusLabel } from './labels'

// Pilihan penilaian: satu level, atau 'auto' untuk membatalkan isian guru sehingga sel kembali ke status otomatis.
export type StatusChoice = Exclude<StatusLevel, ''> | 'auto'

// Teks pilihan 'auto'. Sel tanpa status otomatis (mis. SEA) kembali kosong.
export const revertLabel = (cell: StatusCell) => (cell.system ? `Otomatis: ${statusLabel[cell.system]}` : 'Kosongkan')

// Satu-satunya bentuk permintaan koreksi status / isian SEA ke backend, dipakai drawer dan mode Isi status.
export function submitOverride(
  submit: SubmitFunction,
  { periodKey, studentId, cell, status }: { periodKey: string; studentId: number; cell: StatusCell; status: StatusChoice },
) {
  void submit(
    { period_key: periodKey, student_id: studentId, aspect: cell.aspect, scope_name: cell.scope, status },
    { method: 'post', action: '/api/progress/overrides', encType: 'application/json' },
  )
}
