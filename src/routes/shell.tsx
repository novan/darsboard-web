import { Form, NavLink, Outlet, redirect, useLoaderData, useSearchParams, type LoaderFunctionArgs, type ShouldRevalidateFunctionArgs } from 'react-router'
import { ChartLine, CircleUser, LayoutList, LogOut, Table2, Users } from 'lucide-react'
import type { Me } from '../lib/api'
import { apiGet, getToken } from '../lib/backend.server'
import { Button } from '../components/ui'

// Tata letak untuk halaman yang butuh sesi. Keabsahan token diperiksa backend pada setiap panggilan data.
// Peran dibaca dari /api/me supaya menu mengikuti hak akses; backend tetap memeriksanya di setiap panggilan.
export async function loader({ request }: LoaderFunctionArgs) {
  if (!(await getToken(request))) {
    const u = new URL(request.url)
    throw redirect(`/login?from=${encodeURIComponent(u.pathname + u.search)}`)
  }
  const me = await apiGet<Me>(request, '/api/me')
  return { role: me.ok ? me.data.role : null }
}

// Revalidasi peran hanya saat berpindah rute atau setelah aksi; filter di dalam halaman tidak perlu memanggil /api/me.
export function shouldRevalidate({ currentUrl, nextUrl, formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  if (formMethod || currentUrl.pathname !== nextUrl.pathname) return defaultShouldRevalidate
  return false
}

const navClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-navy-700 ${
    isActive ? 'border-navy-900 text-navy-900' : 'border-transparent text-muted hover:text-navy-700'
  }`

export default function Shell() {
  const { role } = useLoaderData<typeof loader>()
  // Peran yang tidak terbaca hanya melihat menu yang dimiliki semua peran.
  const management = role === 'manajemen'
  const overview = management || role === 'koordinator'
  // Pilihan unit dan periode ikut terbawa saat berpindah antara Agenda dan Murid.
  const [params] = useSearchParams()
  const keep = new URLSearchParams()
  for (const k of ['unit', 'period']) {
    const v = params.get(k)
    if (v) keep.set(k, v)
  }
  const qs = keep.size > 0 ? `?${keep}` : ''
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <header className="flex items-center justify-between gap-3 py-4 print:py-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-gold-500">Darsyafii Islamic School</p>
          <h1 className="text-xl font-extrabold text-navy-900">Dashboard Evaluasi</h1>
        </div>
        <Form method="post" action="/logout" className="print:hidden">
          <Button variant="ghost" type="submit">
            <LogOut className="h-4 w-4" aria-hidden /> Keluar
          </Button>
        </Form>
      </header>
      <nav aria-label="Menu utama" className="mb-4 flex gap-1 overflow-x-auto border-b border-line print:hidden">
        {overview && (
          <NavLink to={`/${qs}`} end className={navClass}>
            <LayoutList className="h-4 w-4" aria-hidden /> Agenda temuan
          </NavLink>
        )}
        <NavLink to={`/progress${qs}`} className={navClass}>
          <Table2 className="h-4 w-4" aria-hidden /> Progress Status
        </NavLink>
        {overview && (
          <NavLink to={`/laporan${qs}`} className={navClass}>
            <ChartLine className="h-4 w-4" aria-hidden /> Laporan
          </NavLink>
        )}
        {management && (
          <NavLink to="/pengguna" className={navClass}>
            <Users className="h-4 w-4" aria-hidden /> Pengguna
          </NavLink>
        )}
        <NavLink to="/profil" className={navClass}>
          <CircleUser className="h-4 w-4" aria-hidden /> Profil
        </NavLink>
      </nav>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
