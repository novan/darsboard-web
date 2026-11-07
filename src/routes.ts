import { index, layout, route, type RouteConfig } from '@react-router/dev/routes'

export default [
  route('login', 'routes/login.tsx'),
  route('logout', 'routes/logout.tsx'),
  route('favicon.ico', 'routes/favicon.ts'),
  // Proxy ke backend untuk panggilan API dari browser (mis. riwayat murid).
  route('api/*', 'routes/api-proxy.ts'),
  layout('routes/shell.tsx', [index('routes/agenda.tsx'), route('murid', 'routes/murid.tsx'), route('nilai', 'routes/nilai.tsx'), route('laporan', 'routes/laporan.tsx'), route('temuan/:id', 'routes/finding.tsx')]),
] satisfies RouteConfig
