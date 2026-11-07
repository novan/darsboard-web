import type { Config } from '@react-router/dev/config'

// Server Node melihat http saat di belakang tunnel/proxy TLS, sehingga header Origin https dari browser
// ditolak sebagai CSRF. Isi ALLOWED_ACTION_ORIGINS saat build (host dipisah koma, mis. dashboard.contoh.sch.id).
const allowedActionOrigins = (process.env.ALLOWED_ACTION_ORIGINS ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

// Mode SSR: HTML dirender di server Node; panggilan API dari browser lewat proxy di server yang sama.
export default {
  appDirectory: 'src',
  ssr: true,
  allowedActionOrigins,
} satisfies Config
