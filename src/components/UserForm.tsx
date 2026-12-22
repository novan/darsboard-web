import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useFetcher } from 'react-router'
import type { Role, TeacherItem, Unit, UserItem } from '../lib/api'
import { roleHint, roleLabel } from '../lib/labels'
import { MIN_PASSWORD, PasswordField } from './PasswordField'
import { TeacherPicker } from './TeacherPicker'
import { Button, Dialog, ErrorText, inputClass } from './ui'

export type UserAction =
  | { intent: 'create'; email: string; password: string; role: Role; unit: Unit | ''; teacher_ids: number[] }
  | { intent: 'update'; id: number; email?: string; role?: Role; unit?: Unit | ''; teacher_ids?: number[]; active?: boolean }
  | { intent: 'reset'; id: number; password: string }

export type UserActionResult = { ok: true } | { ok: false; message: string }

// Kirim satu aksi akun; onDone dipanggil sekali setelah berhasil, onFail setelah ditolak.
function useUserAction(onDone: () => void, onFail?: () => void) {
  const fetcher = useFetcher<UserActionResult>()
  const { state, data } = fetcher
  useEffect(() => {
    if (state !== 'idle' || !data) return
    if (data.ok) onDone()
    else onFail?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, data])
  return {
    busy: state !== 'idle',
    error: state === 'idle' && data && !data.ok ? data.message : '',
    send: (a: UserAction) => void fetcher.submit(a, { method: 'post', encType: 'application/json' }),
  }
}

function Actions({ busy, submit, onBack, back = 'Batal' }: { busy: boolean; submit: string; onBack: () => void; back?: string }) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="ghost" onClick={onBack} disabled={busy}>
        {back}
      </Button>
      <Button type="submit" disabled={busy}>
        {busy ? 'Menyimpan…' : submit}
      </Button>
    </div>
  )
}

function Choice<T extends string>({ legend, name, value, options, onChange }: { legend: string; name: string; value: T | ''; options: { value: T; label: string; hint?: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm ${value === o.value ? 'border-navy-700 bg-navy-50' : 'border-line'}`}>
          <input type="radio" className="mt-1" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span>
            <span className="font-semibold">{o.label}</span>
            {o.hint && <span className="block text-xs text-muted">{o.hint}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

const sameIds = (a: number[], b: number[]) => a.length === b.length && a.every((x) => b.includes(x))

// Tambah akun (tanpa user) atau ubah akun. Perubahan yang mengakhiri sesi dikonfirmasi dulu di dialog yang sama.
export function UserForm({ user, users, teachers, onClose, onDone }: { user?: UserItem; users: UserItem[]; teachers: TeacherItem[]; onClose: () => void; onDone: (msg: string) => void }) {
  const [email, setEmail] = useState(user?.email ?? '')
  const [role, setRole] = useState<Role>(user?.role ?? 'guru')
  const [unit, setUnit] = useState<Unit | ''>(user?.unit ?? '')
  const before = user?.teachers.map((t) => t.id) ?? []
  const [picked, setPicked] = useState<number[]>(before)
  const [problem, setProblem] = useState('')
  const [warnings, setWarnings] = useState<string[]>([])
  const cleanEmail = email.trim()
  const { busy, error, send } = useUserAction(
    () => onDone(user ? `Perubahan akun ${cleanEmail} tersimpan.` : `Akun ${cleanEmail} dibuat. Sampaikan email dan kata sandinya langsung kepada yang bersangkutan.`),
    // Server menolak: tampilkan lagi formulirnya, isian tetap ada.
    () => setWarnings([]),
  )

  const finalUnit = role === 'koordinator' ? unit : ''
  const finalTeachers = role === 'manajemen' ? [] : picked

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    if (!cleanEmail) return setProblem('Email wajib diisi.')
    if (role === 'koordinator' && !unit) return setProblem('Pilih unit yang dipimpin koordinator.')
    if (!user) {
      const field = form.elements.namedItem('password') as HTMLInputElement
      if ([...field.value].length < MIN_PASSWORD) return setProblem(`Kata sandi minimal ${MIN_PASSWORD} karakter.`)
      setProblem('')
      send({ intent: 'create', email: cleanEmail, password: field.value, role, unit: finalUnit, teacher_ids: finalTeachers })
      field.value = ''
      return
    }
    setProblem('')
    const emailChanged = cleanEmail.toLowerCase() !== user.email
    const roleChanged = role !== user.role
    if (warnings.length === 0 && (emailChanged || roleChanged)) {
      const w: string[] = []
      if (emailChanged) w.push(`Email untuk masuk berubah menjadi ${cleanEmail}.`)
      if (roleChanged) w.push(`Peran berubah dari ${roleLabel[user.role]} menjadi ${roleLabel[role]}.`)
      if (roleChanged && role === 'manajemen' && before.length > 0) w.push(`Pemetaan ke ${user.teachers.map((t) => t.name).join(', ')} dilepas.`)
      if (roleChanged && user.unit) w.push(`Akun tidak lagi memimpin unit ${user.unit}.`)
      w.push('Semua sesi akun ini berakhir dan pemiliknya harus masuk lagi.')
      return setWarnings(w)
    }
    send({
      intent: 'update',
      id: user.id,
      ...(emailChanged && { email: cleanEmail }),
      ...(roleChanged && { role }),
      ...(finalUnit !== user.unit && { unit: finalUnit }),
      ...(!sameIds(finalTeachers, before) && { teacher_ids: finalTeachers }),
    })
  }

  const confirming = warnings.length > 0
  return (
    <Dialog title={user ? `Ubah akun ${user.email}` : 'Tambah pengguna'} busy={busy} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        {confirming ? (
          <Warning lines={warnings} focus />
        ) : (
          <>
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Email
              <input className={inputClass} type="email" autoComplete="off" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {!user && <PasswordField label="Kata sandi" name="password" autoComplete="new-password" />}
            <Choice
              legend="Peran"
              name="role"
              value={role}
              options={(['guru', 'koordinator', 'manajemen'] as Role[]).map((r) => ({ value: r, label: roleLabel[r], hint: roleHint[r] }))}
              onChange={setRole}
            />
            {role === 'koordinator' && (
              <Choice<Unit> legend="Unit yang dipimpin" name="unit" value={unit} options={[{ value: 'TK', label: 'TK' }, { value: 'SD', label: 'SD' }]} onChange={setUnit} />
            )}
            {role !== 'manajemen' && (
              <TeacherPicker
                teachers={teachers}
                selected={picked}
                onChange={setPicked}
                userId={user?.id}
                unit={finalUnit}
                ownerEmail={(id) => users.find((u) => u.id === id)?.email ?? 'akun lain'}
              />
            )}
          </>
        )}
        {!confirming && (problem || error) && <ErrorText>{problem || error}</ErrorText>}
        <Actions
          busy={busy}
          submit={confirming ? 'Ya, simpan' : user ? 'Simpan' : 'Tambah pengguna'}
          back={confirming ? 'Kembali' : 'Batal'}
          onBack={confirming ? () => setWarnings([]) : onClose}
        />
      </form>
    </Dialog>
  )
}

// focus: pindahkan fokus ke peringatan saat ia menggantikan isian yang sedang difokus.
function Warning({ lines, focus = false }: { lines: ReactNode[]; focus?: boolean }) {
  const ref = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (focus) ref.current?.focus()
  }, [focus])
  return (
    <ul ref={ref} tabIndex={-1} role="alert" className="list-disc rounded-lg border border-warn/30 bg-warn-bg py-3 pl-7 pr-3 text-sm text-warn">
      {lines.map((l, i) => (
        <li key={i}>{l}</li>
      ))}
    </ul>
  )
}

export function ResetPasswordDialog({ user, onClose, onDone }: { user: UserItem; onClose: () => void; onDone: (msg: string) => void }) {
  const [problem, setProblem] = useState('')
  const { busy, error, send } = useUserAction(() => onDone(`Kata sandi ${user.email} diganti. Sampaikan kata sandi barunya langsung kepada yang bersangkutan.`))
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const field = e.currentTarget.elements.namedItem('password') as HTMLInputElement
    if ([...field.value].length < MIN_PASSWORD) return setProblem(`Kata sandi minimal ${MIN_PASSWORD} karakter.`)
    setProblem('')
    send({ intent: 'reset', id: user.id, password: field.value })
    field.value = ''
  }
  return (
    <Dialog title={`Reset kata sandi ${user.email}`} busy={busy} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Warning lines={['Kata sandi lama tidak berlaku lagi.', 'Semua sesi akun ini berakhir dan pemiliknya harus masuk lagi.']} />
        <PasswordField label="Kata sandi baru" name="password" autoComplete="new-password" />
        {(problem || error) && <ErrorText>{problem || error}</ErrorText>}
        <Actions busy={busy} submit="Ganti kata sandi" onBack={onClose} />
      </form>
    </Dialog>
  )
}

export function ActiveDialog({ user, onClose, onDone }: { user: UserItem; onClose: () => void; onDone: (msg: string) => void }) {
  const next = !user.active
  const { busy, error, send } = useUserAction(() => onDone(`Akun ${user.email} ${next ? 'diaktifkan' : 'dinonaktifkan'}.`))
  return (
    <Dialog title={`${next ? 'Aktifkan' : 'Nonaktifkan'} akun ${user.email}?`} busy={busy} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send({ intent: 'update', id: user.id, active: next })
        }}
        className="flex flex-col gap-4"
      >
        {next ? (
          <p className="text-sm">Pemilik akun bisa masuk lagi dengan kata sandi terakhirnya.</p>
        ) : (
          <Warning
            lines={[
              'Semua sesi akun ini berakhir dan pemiliknya tidak bisa masuk.',
              ...(user.teachers.length > 0 ? ['Pemetaan gurunya tetap tersimpan. Lepaskan lewat Ubah bila guru itu akan dipakai akun lain.'] : []),
            ]}
          />
        )}
        {error && <ErrorText>{error}</ErrorText>}
        <Actions busy={busy} submit={next ? 'Aktifkan' : 'Nonaktifkan'} onBack={onClose} />
      </form>
    </Dialog>
  )
}
