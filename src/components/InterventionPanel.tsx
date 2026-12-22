import { useEffect, useRef, useState } from 'react'
import { useFetcher } from 'react-router'
import type { ProgressIntervention, SupportTier } from '../lib/api'
import { supportTierMeta } from '../lib/api'
import { Button } from './ui'

// Panel intervensi Support Tier (F3, F4, R12–R15): tiga field wajib, tier, riwayat ringkas, tombol tutup.
// Draf "belum lengkap" boleh disimpan; lengkap berarti tiga field terisi. Konflik versi (409) menampilkan status terbaru.
export function InterventionPanel({
  studentId,
  aspect,
  scope,
  initial,
  canEdit,
  denyReason,
  onAnnounce,
  onSaved,
}: {
  studentId: number
  aspect: string
  scope: string
  initial?: ProgressIntervention
  canEdit: boolean
  denyReason?: string
  onAnnounce: (msg: string, kind?: 'status' | 'alert') => void
  onSaved?: () => void
}) {
  const fetcher = useFetcher<{ id?: number; complete?: boolean; header?: boolean; error?: string; message?: string }>()
  const closeFetcher = useFetcher<{ id?: number; closed?: boolean; error?: string; message?: string }>()
  const [tier, setTier] = useState<SupportTier>(initial?.tier ?? 2)
  const [gap, setGap] = useState(initial?.identified_gap ?? '')
  const [objective, setObjective] = useState(initial?.objective ?? '')
  const [plan, setPlan] = useState(initial?.action_plan ?? '')
  const complete = gap.trim() !== '' && objective.trim() !== '' && plan.trim() !== ''
  const conflict = fetcher.data?.error === 'conflict'
  const closed = !!initial?.closed_at
  // Tiap respons diproses sekali saja: efek ikut berjalan ulang saat callback induk berganti identitas (mis. setelah
  // onSaved memuat ulang data), dan tanpa penanda ini pengumuman/onSaved akan terpanggil berulang.
  const handledSave = useRef<unknown>(null)
  const handledClose = useRef<unknown>(null)

  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data && handledSave.current !== fetcher.data) {
      handledSave.current = fetcher.data
      if (fetcher.data.error === 'conflict') {
        onAnnounce(fetcher.data.message ?? 'Intervensi sudah diubah orang lain. Muat ulang halaman untuk melihat versi terbaru, lalu coba lagi.', 'alert')
      } else if (fetcher.data.error) {
        onAnnounce(fetcher.data.message ?? 'Gagal menyimpan intervensi.', 'alert')
      } else {
        onAnnounce(fetcher.data.complete ? 'Intervensi tersimpan (lengkap).' : 'Draf intervensi tersimpan (belum lengkap).')
        onSaved?.()
      }
    }
  }, [fetcher.state, fetcher.data, onAnnounce, onSaved])

  useEffect(() => {
    if (closeFetcher.state === 'idle' && closeFetcher.data && handledClose.current !== closeFetcher.data) {
      handledClose.current = closeFetcher.data
      if (closeFetcher.data.error) {
        onAnnounce(closeFetcher.data.message ?? 'Gagal menutup intervensi.', 'alert')
      } else if (closeFetcher.data.closed) {
        onAnnounce('Intervensi ditutup.')
        onSaved?.()
      }
    }
  }, [closeFetcher.state, closeFetcher.data, onAnnounce, onSaved])

  const save = () => {
    onAnnounce('Menyimpan intervensi…')
    // Hanya field terisi; nilai undefined tidak boleh masuk JsonValue.
    const payload: Record<string, string | number> = {
      student_id: studentId,
      aspect,
      scope_name: scope,
      tier,
      identified_gap: gap,
      objective,
      action_plan: plan,
    }
    if (initial?.id) payload.id = initial.id
    if (initial?.version != null) payload.version = initial.version
    fetcher.submit(payload, { method: 'post', action: '/api/progress/interventions', encType: 'application/json' })
  }

  const close = () => {
    if (!initial?.id) return
    closeFetcher.submit({}, { method: 'post', action: `/api/progress/interventions/${initial.id}/close` })
  }

  const editBlocked = !canEdit || closed

  return (
    <section aria-label={`Intervensi ${scope}`} className="rounded-lg border border-line p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-extrabold text-navy-900">Support Tier · {scope}</h4>
        <span className="text-xs text-muted">{supportTierMeta[tier].name}</span>
        {!complete ? (
          <span className="rounded bg-warn-bg px-1.5 text-xs font-semibold text-warn">belum lengkap</span>
        ) : (
          <span className="rounded bg-ok-bg px-1.5 text-xs font-semibold text-ok">lengkap</span>
        )}
        {initial?.no_longer_needed && <span className="rounded bg-paper px-1.5 text-xs text-muted">tidak lagi diperlukan</span>}
        {closed && <span className="rounded bg-paper px-1.5 text-xs text-muted">tertutup</span>}
      </div>
      <label className="mb-2 block text-xs font-semibold text-muted">
        Tier
        <select
          value={tier}
          onChange={(e) => setTier(Number(e.target.value) as SupportTier)}
          disabled={editBlocked}
          className="mt-1 block w-full rounded border border-line p-1.5 text-sm"
        >
          {([1, 2, 3] as const).map((t) => (
            <option key={t} value={t}>
              {supportTierMeta[t].label} · {supportTierMeta[t].name}
            </option>
          ))}
        </select>
      </label>
      {(
        [
          ['Identified Learning Gap', gap, setGap, 'mis. belum bisa mengurutkan bilangan'],
          ['Intervention Objective', objective, setObjective, 'mis. mampu mengurutkan bilangan sampai 100'],
          ['Action Plan', plan, setPlan, 'mis. pengajaran ulang kelompok kecil, latihan terarah'],
        ] as const
      ).map(([label, value, set, placeholder]) => (
        <label key={label} className="mb-2 block text-xs font-semibold text-muted">
          {label} <span aria-hidden>*</span>
          <textarea
            value={value}
            onChange={(e) => set(e.target.value)}
            disabled={editBlocked}
            rows={2}
            maxLength={2000}
            placeholder={placeholder}
            className="mt-1 block w-full rounded border border-line p-1.5 text-sm"
          />
        </label>
      ))}
      {conflict && (
        <p role="alert" className="mb-2 rounded border border-danger/30 bg-danger-bg p-2 text-xs text-danger">
          Versi di server berubah. Muat ulang halaman untuk membandingkan, lalu simpan ulang.
        </p>
      )}
      {!canEdit && denyReason && <p className="mb-2 text-xs text-muted">{denyReason}</p>}
      {canEdit && !closed && (
        <div className="flex gap-2">
          <Button type="button" onClick={save} disabled={fetcher.state !== 'idle'}>
            {complete ? 'Simpan intervensi' : 'Simpan draf'}
          </Button>
          {initial?.id && (
            <Button type="button" variant="ghost" onClick={close} disabled={closeFetcher.state !== 'idle'}>
              Tutup intervensi
            </Button>
          )}
        </div>
      )}
    </section>
  )
}
