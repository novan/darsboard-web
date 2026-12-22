import type { SubmitFunction } from 'react-router'
import type { StatusCell } from './api'

// Satu-satunya bentuk permintaan koreksi status / isian SEA ke backend, dipakai drawer dan mode Isi status.
export function submitOverride(
  submit: SubmitFunction,
  { periodKey, studentId, cell, status }: { periodKey: string; studentId: number; cell: StatusCell; status: string },
) {
  void submit(
    { period_key: periodKey, student_id: studentId, aspect: cell.aspect, scope_name: cell.scope, status },
    { method: 'post', action: '/api/progress/overrides', encType: 'application/json' },
  )
}
