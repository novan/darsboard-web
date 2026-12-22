import { redirect, type LoaderFunctionArgs } from 'react-router'

// /nilai dan /murid lama dialihkan ke halaman Progress Status gabungan (R16), mempertahankan query unit/period.
export function loader({ request }: LoaderFunctionArgs) {
  const u = new URL(request.url)
  const params = new URLSearchParams()
  const unit = u.searchParams.get('unit')
  if (unit) params.set('unit', unit)
  const period = u.searchParams.get('period')
  if (period) params.set('period', period)
  const qs = params.size > 0 ? `?${params}` : ''
  throw redirect(`/progress${qs}`)
}
