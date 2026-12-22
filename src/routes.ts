import { index, layout, route, type RouteConfig } from '@react-router/dev/routes'

export default [
  route('login', 'routes/login.tsx'),
  route('logout', 'routes/logout.tsx'),
  route('favicon.ico', 'routes/favicon.ts'),
  // Proxy ke backend untuk panggilan API dari browser (mis. riwayat murid).
  route('api/*', 'routes/api-proxy.ts'),
  route('murid', 'routes/redirect-progress.tsx', { id: 'redirect-murid' }),
  route('nilai', 'routes/redirect-progress.tsx', { id: 'redirect-nilai' }),
  layout('routes/shell.tsx', [index('routes/agenda.tsx'), route('progress', 'routes/progress.tsx'), route('laporan', 'routes/laporan.tsx'), route('temuan/:id', 'routes/finding.tsx'), route('pengguna', 'routes/pengguna.tsx'), route('profil', 'routes/profil.tsx')]),
] satisfies RouteConfig
