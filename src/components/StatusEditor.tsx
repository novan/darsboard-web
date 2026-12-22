import { useEffect, useRef, useState } from 'react'
import { useFetcher } from 'react-router'
import type { StatusCell, StatusLevel } from '../lib/api'
import { statusLabel, statusTone } from '../lib/labels'
import { useLoad } from '../lib/useLoad'
import { Button, Badge } from './ui'

type IndicatorsResponse = {
  version: string
  grade?: string
  dimensions: string[]
  levels?: Record<string, Record<string, string>>
}

// Penyunting satu sel status: koreksi status otomatis atau isian SEA manual (F2, R4–R6).
// Memakai useFetcher untuk submit di tempat; state menyimpan/tersimpan/gagal/konflik diumumkan lewat live region.
export function StatusEditor({
  studentId,
  periodKey,
  grade,
  cell,
  canEdit,
  denyReason,
  onAnnounce,
  onSaved,
}: {
  studentId: number
  periodKey: string
  grade: string
  cell: StatusCell
  canEdit: boolean
  denyReason?: string
  onAnnounce: (msg: string, kind?: 'status' | 'alert') => void
  // Dipanggil sekali setelah tersimpan (mis. memuat ulang riwayat perubahan di drawer).
  onSaved?: () => void
}) {
  const fetcher = useFetcher<{ id?: number; is_draft?: boolean; error?: string; message?: string }>()
  const [open, setOpen] = useState(false)
  const firstRef = useRef<HTMLButtonElement>(null)
  const level: StatusLevel = cell.status
  const current = level === '' ? 'Belum ada data' : statusLabel[level]
  const edited = !!cell.edited
  const systemLabel = cell.system ? statusLabel[cell.system] : ''
  // Referensi indikator per grade dari workbook (R6) hanya dimuat saat dialog dibuka.
  const ind = useLoad<IndicatorsResponse>(open && cell.aspect === 'sea' ? `/api/progress/indicators?grade=${encodeURIComponent(grade)}` : null)

  useEffect(() => {
    if (fetcher.state === 'idle' && fetcher.data) {
      if (fetcher.data.error) {
        const msg = fetcher.data.message ?? 'Gagal menyimpan.'
        onAnnounce(`Gagal menyimpan ${cell.scope}: ${msg}`, 'alert')
      } else {
        onAnnounce(`Tersimpan: ${cell.scope} menjadi ${current}${fetcher.data.is_draft ? ' (draf bulan berjalan)' : ''}.`)
        setOpen(false)
        onSaved?.()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.state, fetcher.data])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    firstRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const editHint = canEdit ? 'Ubah status' : denyReason ?? 'Anda tidak mengajar murid ini'

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={!canEdit}
        aria-label={`${cell.scope}: ${current}${edited ? ', dikoreksi guru' : ''}${canEdit ? '. Ubah status' : ''}`}
        title={editHint}
        className="inline-flex items-center focus-visible:outline-2 focus-visible:outline-navy-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className="text-[10px] text-muted">{cell.scope}</span>
        <span className="sr-only">: </span>
        <span
          className={`ml-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${toneClass(level)} ${
            edited ? 'ring-1 ring-navy-700/40' : ''
          }`}
        >
          {level === '' ? '–' : statusLabel[level]}
          {edited && <span className="ml-1 text-[10px] font-bold">· koreksi</span>}
        </span>
      </button>
    )
  }

  const pick = (next: Exclude<StatusLevel, ''>) => {
    onAnnounce(`Menyimpan ${cell.scope}…`)
    fetcher.submit(
      { period_key: periodKey, student_id: studentId, aspect: cell.aspect, scope_name: cell.scope, status: next },
      { method: 'post', action: '/api/progress/overrides', encType: 'application/json' },
    )
  }

  const levels = ind.state === 'ok' ? ind.data.levels : undefined

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30" onClick={() => setOpen(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Ubah status ${cell.scope}`}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="mb-1 text-base font-extrabold text-navy-900">{cell.scope}</h3>
        <p className="mb-2 text-xs text-muted">
          {edited && systemLabel
            ? `Dikoreksi guru · status sistem: ${systemLabel}`
            : cell.source === 'gk'
              ? 'Status otomatis dari nilai GK; koreksi bila ada anomali.'
              : cell.source === 'skolu'
                ? 'Status otomatis dari level Skolu; koreksi bila ada anomali.'
                : 'Belum ada data otomatis; isi status manual.'}
        </p>
        {(cell.missing ?? 0) > 0 || (cell.zero ?? 0) > 0 ? (
          <p className="mb-2 text-xs text-muted">
            Tugas kosong: {cell.missing ?? 0} · tugas bernilai nol: {cell.zero ?? 0}
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          {(['flourishing', 'on_track', 'developing', 'needs_attention'] as const).map((l, i) => (
            <button
              key={l}
              ref={i === 0 ? firstRef : undefined}
              type="button"
              onClick={() => pick(l)}
              disabled={fetcher.state !== 'idle'}
              className={`rounded-lg border px-3 py-2 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-navy-700 disabled:opacity-60 ${toneClass(l)} ${
                l === level ? 'ring-2 ring-navy-700' : ''
              }`}
            >
              {statusLabel[l]}
            </button>
          ))}
        </div>
        {cell.aspect === 'sea' && (
          <details className="mt-3 rounded-lg border border-line bg-paper p-2 text-xs">
            <summary className="cursor-pointer font-bold text-navy-900">
              Referensi indikator {cell.scope} · grade {grade}
            </summary>
            {ind.state === 'loading' && <p className="mt-2 text-muted">Memuat referensi…</p>}
            {ind.state === 'error' && <p className="mt-2 text-muted">Referensi indikator belum tersedia.</p>}
            {levels && (
              <dl className="mt-2 flex flex-col gap-1.5">
                {(['flourishing', 'on_track', 'developing', 'needs_attention'] as const).map((l) => (
                  <div key={l}>
                    <dt className="font-semibold">{statusLabel[l]}</dt>
                    <dd className="text-muted">{levels[l]?.[cell.scope] ?? '–'}</dd>
                  </div>
                ))}
              </dl>
            )}
          </details>
        )}
        <div className="mt-3 flex items-center justify-between gap-2">
          {fetcher.state !== 'idle' ? <Badge tone="info">Menyimpan…</Badge> : <span />}
          <Button type="button" onClick={() => setOpen(false)} disabled={fetcher.state !== 'idle'}>
            Batal
          </Button>
        </div>
      </div>
    </div>
  )
}

function toneClass(level: StatusLevel): string {
  if (level === '') return 'border-line bg-paper text-muted'
  switch (statusTone[level]) {
    case 'ok':
      return 'border-ok/30 bg-ok-bg text-ok'
    case 'info':
      return 'border-navy-700/20 bg-navy-50 text-navy-700'
    case 'warn':
      return 'border-warn/30 bg-warn-bg text-warn'
    default:
      return 'border-danger/30 bg-danger-bg text-danger'
  }
}
