import type { LoaderFunctionArgs } from 'react-router'
import type { StudentListResponse } from './api'
import { apiGet, periodContext, toFailure } from './backend.server'

// Loader bersama Daftar murid dan Rekap nilai: keduanya menampilkan data /api/students yang sama.
export async function studentListLoader({ request }: LoaderFunctionArgs) {
  const ctx = await periodContext(request)
  if (!ctx.ok) return { periods: null, error: ctx.failure }
  const list = await apiGet<StudentListResponse>(request, `/api/students?unit=${encodeURIComponent(ctx.unit)}&period=${encodeURIComponent(ctx.period)}`)
  return {
    periods: ctx.periods,
    unit: ctx.unit,
    period: ctx.period,
    list: list.ok ? list.data : null,
    error: list.ok ? null : toFailure(list.error),
  }
}
