import { useState } from 'react'
import { Link, useLoaderData, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import { UserPlus } from 'lucide-react'
import type { Me, TeacherItem, UserItem } from '../lib/api'
import { apiGet, apiSend, toFailure } from '../lib/backend.server'
import { roleLabel } from '../lib/labels'
import { Select } from '../components/Select'
import { ActiveDialog, ResetPasswordDialog, UserForm, type UserAction, type UserActionResult } from '../components/UserForm'
import { Badge, Button, ErrorText, inputClass } from '../components/ui'

export async function loader({ request }: LoaderFunctionArgs) {
  const [me, users, teachers] = await Promise.all([
    apiGet<Me>(request, '/api/me'),
    apiGet<{ users: UserItem[] }>(request, '/api/users'),
    apiGet<{ teachers: TeacherItem[] }>(request, '/api/teachers'),
  ])
  for (const r of [me, users, teachers]) if (!r.ok) return { data: null, error: toFailure(r.error) }
  if (!me.ok || !users.ok || !teachers.ok) throw new Error('tidak tercapai')
  return { data: { selfId: me.data.id, users: users.data.users, teachers: teachers.data.teachers }, error: null }
}

export async function action({ request }: ActionFunctionArgs): Promise<UserActionResult> {
  const { intent, ...body } = (await request.json()) as UserAction
  let res
  if (intent === 'create') {
    res = await apiSend(request, 'POST', '/api/users', body)
  } else {
    const { id, ...patch } = body as { id: number }
    if (!Number.isSafeInteger(id)) return { ok: false, message: 'Akun tidak dikenal.' }
    res = intent === 'reset' ? await apiSend(request, 'POST', `/api/users/${id}/password`, patch) : await apiSend(request, 'PATCH', `/api/users/${id}`, patch)
  }
  return res.ok ? { ok: true } : { ok: false, message: res.error.message }
}

const filters = [
  { value: '', label: 'Semua pengguna' },
  { value: 'manajemen', label: 'Manajemen' },
  { value: 'koordinator', label: 'Koordinator' },
  { value: 'guru', label: 'Guru' },
  { value: 'unmapped', label: 'Belum dipetakan' },
]

const unmapped = (u: UserItem) => u.role === 'guru' && u.teachers.length === 0

type Open = { kind: 'create' } | { kind: 'edit' | 'reset' | 'active'; user: UserItem } | null

export default function Pengguna() {
  const { data, error } = useLoaderData<typeof loader>()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [open, setOpen] = useState<Open>(null)
  const [notice, setNotice] = useState('')

  if (!data) return <ErrorText>{error.message}</ErrorText>

  const q = query.trim().toLowerCase()
  const shown = data.users.filter(
    (u) =>
      (!q || u.email.includes(q) || u.teachers.some((t) => t.name.toLowerCase().includes(q))) &&
      (!filter || (filter === 'unmapped' ? unmapped(u) : u.role === filter)),
  )
  const start = (o: Open) => {
    setNotice('')
    setOpen(o)
  }
  const close = () => setOpen(null)
  const done = (msg: string) => {
    setOpen(null)
    setNotice(msg)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-navy-900">Pengguna</h2>
        <Button type="button" onClick={() => start({ kind: 'create' })}>
          <UserPlus className="h-4 w-4" aria-hidden /> Tambah pengguna
        </Button>
      </div>
      <p role="status" className={notice ? 'rounded-lg border border-ok/30 bg-ok-bg px-3 py-2 text-sm font-semibold text-ok' : 'sr-only'}>
        {notice}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-60 flex-1 flex-col gap-1 text-xs font-semibold text-muted">
          Cari pengguna
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ketik email atau nama guru" className={inputClass} />
        </label>
        <Select label="Tampilkan" value={filter} groups={[{ label: 'Peran', options: filters }]} onChange={setFilter} />
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">Daftar akun dashboard</caption>
          <thead>
            <tr className="border-b border-line bg-paper text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-4 py-2">Akun</th>
              <th className="hidden px-2 py-2 md:table-cell">Peran</th>
              <th className="hidden px-2 py-2 md:table-cell">Guru terpetakan</th>
              <th className="hidden px-2 py-2 md:table-cell">Status</th>
              <th className="px-4 py-2 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-muted">
                  Tidak ada pengguna yang cocok.
                </td>
              </tr>
            )}
            {shown.map((u) => {
              const role = roleLabel[u.role] + (u.unit ? ` ${u.unit}` : '')
              const teachers = unmapped(u) ? <Badge tone="warn">Belum dipetakan</Badge> : u.teachers.map((t) => `${t.name} (ID ${t.id})`).join(', ') || '–'
              const state = u.active ? <Badge tone="ok">Aktif</Badge> : <Badge>Nonaktif</Badge>
              return (
                <tr key={u.id} className="border-b border-line align-top last:border-b-0">
                  <th scope="row" className="px-4 py-3 text-left font-semibold">
                    <span className="break-all">{u.email}</span>
                    {u.id === data.selfId && <span className="ml-1 text-xs font-normal text-muted">(Anda)</span>}
                    <span className="mt-1 flex flex-col items-start gap-1 text-xs font-normal text-muted md:hidden">
                      <span>{role}</span>
                      <span>{teachers}</span>
                      {state}
                    </span>
                  </th>
                  <td className="hidden px-2 py-3 md:table-cell">{role}</td>
                  <td className="hidden px-2 py-3 md:table-cell">{teachers}</td>
                  <td className="hidden px-2 py-3 md:table-cell">{state}</td>
                  <td className="px-4 py-2">
                    <div className="flex flex-col items-stretch justify-end gap-1 md:flex-row">
                      <Button type="button" variant="ghost" aria-label={`Ubah ${u.email}`} onClick={() => start({ kind: 'edit', user: u })}>
                        Ubah
                      </Button>
                      {u.id === data.selfId ? (
                        <Link to="/profil" className="inline-flex items-center justify-center rounded-lg border border-line px-3 py-2 text-sm font-bold text-navy-700 hover:bg-navy-50">
                          Ganti sandi di Profil
                        </Link>
                      ) : (
                        <Button type="button" variant="ghost" aria-label={`Reset sandi ${u.email}`} onClick={() => start({ kind: 'reset', user: u })}>
                          Reset sandi
                        </Button>
                      )}
                      <Button type="button" variant="ghost" aria-label={`${u.active ? 'Nonaktifkan' : 'Aktifkan'} ${u.email}`} onClick={() => start({ kind: 'active', user: u })}>
                        {u.active ? 'Nonaktifkan' : 'Aktifkan'}
                      </Button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {open?.kind === 'create' && <UserForm users={data.users} teachers={data.teachers} onClose={close} onDone={done} />}
      {open?.kind === 'edit' && <UserForm user={open.user} users={data.users} teachers={data.teachers} onClose={close} onDone={done} />}
      {open?.kind === 'reset' && <ResetPasswordDialog user={open.user} onClose={close} onDone={done} />}
      {open?.kind === 'active' && <ActiveDialog user={open.user} onClose={close} onDone={done} />}
    </div>
  )
}
