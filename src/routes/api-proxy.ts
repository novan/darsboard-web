import type { ActionFunctionArgs, LoaderFunctionArgs } from 'react-router'
import { backendFetch } from '../lib/backend.server'

// Proxy /api/* ke backend untuk panggilan dari browser. Token diambil dari cookie sesi, bukan dari header klien.
// Login ditangani halaman /login (cookie diset di server), jadi tidak boleh lewat proxy ini.
// Jalur tulis dicocokkan persis (bukan awalan) supaya tidak ada jalur lain yang menumpang.
const WRITE_PATHS = [/^progress\/overrides$/, /^progress\/interventions$/, /^progress\/interventions\/\d+\/close$/, /^progress\/snapshots\/freeze$/]
const MAX_BODY = 64 * 1024
// Pembekuan manual menghitung ulang di dalam request; tunggu sedikit melewati batas tulis backend untuk jalur ini.
const FREEZE_TIMEOUT_MS = 305_000

const notFound = () => Response.json({ error: 'not_found', message: 'Tidak ditemukan.' }, { status: 404 })

// React Router sudah mendekode splat (mis. %2F menjadi /). Segmen titik, segmen kosong, garis miring terbalik, atau
// sisa persen (mis. %2e) bisa dinormalisasi fetch/URL menjadi jalur lain di backend (contoh: ../../login), jadi ditolak.
function unsafePath(rest: string): boolean {
  if (/[\\%?#]/.test(rest)) return true
  return rest.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')
}

function blockedPath(rest: string): boolean {
  return unsafePath(rest) || rest === 'login' || rest.startsWith('login/')
}

export async function loader({ request, params }: LoaderFunctionArgs) {
  const rest = params['*'] ?? ''
  if (blockedPath(rest)) return notFound()
  const res = await backendFetch(request, `/api/${rest}${new URL(request.url).search}`)
  return new Response(res.body, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('Content-Type') ?? 'application/json', 'Cache-Control': 'no-store' },
  })
}

// Metode tulis (POST/PATCH) hanya untuk jalur yang diizinkan; Origin harus sama-asal (CSRF, KTD9).
export async function action({ request, params }: ActionFunctionArgs) {
  const rest = params['*'] ?? ''
  if (blockedPath(rest)) return notFound()
  if (request.method !== 'POST' && request.method !== 'PATCH') {
    return Response.json({ error: 'method_not_allowed', message: 'Metode tidak didukung.' }, { status: 405 })
  }
  const allowed = WRITE_PATHS.some((p) => p.test(rest))
  if (!allowed) return notFound()
  // Di belakang Caddy/TLS, URL request di Node bisa http sedangkan Origin browser https. ALLOWED_ACTION_ORIGINS
  // (host dipisah koma, diisi saat build/deploy; lihat react-router.config.ts) adalah daftar asal tepercaya.
  const origin = request.headers.get('Origin')
  const expected = new URL(request.url).origin
  const allowedHosts = (process.env.ALLOWED_ACTION_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim().toLowerCase())
    .filter(Boolean)
  let originOk = origin === expected
  if (!originOk && origin && origin !== 'null') {
    try {
      const host = new URL(origin).hostname.toLowerCase()
      originOk = allowedHosts.includes(host) || allowedHosts.includes(new URL(origin).host.toLowerCase())
    } catch {
      originOk = false
    }
  }
  if (!originOk) {
    return Response.json({ error: 'forbidden', message: 'Origin tidak diizinkan.' }, { status: 403 })
  }
  const text = await request.text()
  if (text.length > MAX_BODY) {
    return Response.json({ error: 'bad_request', message: 'Permintaan terlalu besar.' }, { status: 400 })
  }
  const res = await backendFetch(request, `/api/${rest}${new URL(request.url).search}`, {
    method: request.method,
    raw: text,
    headers: { 'Content-Type': 'application/json' },
    timeoutMs: rest === 'progress/snapshots/freeze' ? FREEZE_TIMEOUT_MS : undefined,
  })
  return new Response(res.body, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('Content-Type') ?? 'application/json', 'Cache-Control': 'no-store' },
  })
}
