import { useEffect, useRef } from 'react'
import { data, Form, redirect, useActionData, useLoaderData, useNavigation, type ActionFunctionArgs, type LoaderFunctionArgs } from 'react-router'
import type { Me } from '../lib/api'
import { apiGet, apiSend, sessionCookie, toFailure } from '../lib/backend.server'
import { roleHint, roleLabel } from '../lib/labels'
import { MIN_PASSWORD, PasswordField } from '../components/PasswordField'
import { Button, Card, ErrorText } from '../components/ui'

export async function loader({ request }: LoaderFunctionArgs) {
  const me = await apiGet<Me>(request, '/api/me')
  const changed = new URL(request.url).searchParams.get('sandi') === 'diganti'
  return me.ok ? { me: me.data, changed, error: null } : { me: null, changed, error: toFailure(me.error) }
}

// Token baru dari backend langsung masuk cookie httpOnly, lalu halaman dimuat ulang dengan cookie itu.
export async function action({ request }: ActionFunctionArgs) {
  const form = await request.formData()
  const [old, next, repeat] = ['old', 'new', 'repeat'].map((k) => String(form.get(k) ?? ''))
  if (!old || !next) return data({ error: 'Isi kata sandi lama dan kata sandi baru.' }, { status: 400 })
  if ([...next].length < MIN_PASSWORD) return data({ error: `Kata sandi baru minimal ${MIN_PASSWORD} karakter.` }, { status: 400 })
  if (next !== repeat) return data({ error: 'Ulangan kata sandi baru tidak sama.' }, { status: 400 })
  const res = await apiSend<{ token: string }>(request, 'POST', '/api/me/password', { old_password: old, new_password: next })
  if (!res.ok) return data({ error: res.error.message }, { status: res.error.status })
  return redirect('/profil?sandi=diganti', { headers: { 'Set-Cookie': await sessionCookie.serialize(res.data.token) } })
}

export default function Profil() {
  const { me, changed, error } = useLoaderData<typeof loader>()
  const result = useActionData<typeof action>()
  const busy = useNavigation().state !== 'idle'
  const form = useRef<HTMLFormElement>(null)
  // Kosongkan isian sandi setiap kali penggantian berhasil (loader jalan lagi tanpa hasil action).
  useEffect(() => {
    if (changed && !result) form.current?.reset()
  }, [changed, me, result])
  if (!me) return <ErrorText>{error.message}</ErrorText>
  return (
    <div className="flex max-w-lg flex-col gap-4">
      <h2 className="text-lg font-extrabold text-navy-900">Profil</h2>
      <Card>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted">Email</dt>
          <dd className="break-all font-semibold">{me.email}</dd>
          <dt className="text-muted">Peran</dt>
          <dd>
            <span className="font-semibold">{roleLabel[me.role]}</span>
            <span className="block text-xs text-muted">{roleHint[me.role]}</span>
          </dd>
          {me.unit && (
            <>
              <dt className="text-muted">Unit</dt>
              <dd className="font-semibold">{me.unit}</dd>
            </>
          )}
        </dl>
      </Card>
      <Card>
        <h3 className="mb-3 text-base font-extrabold text-navy-900">Ganti kata sandi</h3>
        {changed && !result && (
          <p role="status" className="mb-3 rounded-lg border border-ok/30 bg-ok-bg px-3 py-2 text-sm font-semibold text-ok">
            Kata sandi diganti. Perangkat lain yang memakai akun ini harus masuk lagi.
          </p>
        )}
        <Form ref={form} method="post" action="/profil" noValidate className="flex flex-col gap-3">
          <input type="email" className="hidden" name="username" autoComplete="username" value={me.email} readOnly />
          <PasswordField label="Kata sandi lama" name="old" autoComplete="current-password" />
          <PasswordField label="Kata sandi baru" name="new" autoComplete="new-password" />
          <PasswordField label="Ulangi kata sandi baru" name="repeat" autoComplete="new-password" />
          {result?.error && <ErrorText>{result.error}</ErrorText>}
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? 'Menyimpan…' : 'Ganti kata sandi'}
            </Button>
          </div>
        </Form>
      </Card>
    </div>
  )
}
