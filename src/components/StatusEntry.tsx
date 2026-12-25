import { useEffect, useRef, useState } from 'react'
import { useFetcher } from 'react-router'
import type { StatusCell, StatusLevel } from '../lib/api'
import { statusLabel, statusLevelIds, toneClass } from '../lib/labels'
import { useLoad } from '../lib/useLoad'
import { revertLabel, submitOverride, type StatusChoice } from '../lib/overrides'

export type IndicatorsResponse = {
  version: string
  grade?: string
  dimensions: string[]
  levels?: Record<string, Record<string, string>>
}

export const indicatorsPath = (grade: string) => `/api/progress/indicators?grade=${encodeURIComponent(grade)}`

// Indikator empat level untuk satu dimensi SEA (R6).
export function IndicatorList({ levels, scope }: { levels: Record<string, Record<string, string>>; scope: string }) {
  return (
    <dl className="mt-2 flex flex-col gap-1.5">
      {statusLevelIds.map((l) => (
        <div key={l}>
          <dt className="font-semibold">{statusLabel[l]}</dt>
          <dd className="text-muted">{levels[l]?.[scope] ?? '–'}</dd>
        </div>
      ))}
    </dl>
  )
}

// Panel di samping tabel saat mode Isi status: penghitung kelengkapan kelas itu dan panduan mengisi per aspek.
export function EntryPanel({
  grade,
  subjects,
  dimensions,
  seaTotal,
  seaDone,
  total,
  provisional,
}: {
  grade: string
  // Mapel Diniyyah yang boleh diisi aktor di kelas ini, dengan jumlah murid yang statusnya sudah ada.
  subjects: { scope: string; filled: number }[]
  // Dimensi SEA yang boleh diisi aktor di kelas ini, dan jumlah murid yang semua dimensi itu sudah terisi.
  dimensions: string[]
  // Jumlah semua dimensi SEA, termasuk yang hanya diisi wali kelas.
  seaTotal: number
  seaDone: number
  total: number
  provisional: boolean
}) {
  return (
    <aside aria-label="Panduan mengisi status" className="flex flex-col gap-2 rounded-xl border border-line bg-white p-3 text-xs xl:w-72 xl:shrink-0">
      {provisional && <p className="rounded-lg bg-warn-bg px-2 py-1 text-warn">Bulan berjalan: isian disimpan sebagai draf.</p>}
      {subjects.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="font-bold uppercase tracking-wide text-muted">Diniyyah</h3>
          <ul role="status" className="text-sm font-extrabold text-navy-900">
            {subjects.map((x) => (
              <li key={x.scope}>
                {x.scope}: {x.filled} dari {total} murid terisi
              </li>
            ))}
          </ul>
          <p className="text-muted">
            Status terisi otomatis dari Skolu atau Guru Kreator. Isi yang masih kosong, dan ubah hanya bila keliru. Status yang
            Anda pilih menggantikan status otomatis untuk bulan ini.
          </p>
        </section>
      )}
      <p className="text-muted">Salah pilih? Buka lagi pilihannya, lalu pilih yang bertanda ↺ untuk membatalkan isian.</p>
      {dimensions.length > 0 && <SeaGuide grade={grade} dimensions={dimensions} partial={dimensions.length < seaTotal} done={seaDone} total={total} />}
    </aside>
  )
}

function SeaGuide({ grade, dimensions, partial, done, total }: { grade: string; dimensions: string[]; partial: boolean; done: number; total: number }) {
  const ind = useLoad<IndicatorsResponse>(indicatorsPath(grade))
  const levels = ind.state === 'ok' ? ind.data.levels : undefined
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-bold uppercase tracking-wide text-muted">Social-Emotional-Adab</h3>
      <p role="status" className="text-sm font-extrabold text-navy-900">
        {done} dari {total} murid sudah dinilai {dimensions.length === 1 ? dimensions[0] : 'SEA'}
      </p>
      {partial && <p className="text-muted">Dimensi SEA lainnya diisi wali kelas.</p>}
      <h4 className="font-bold text-muted">Referensi indikator · grade {grade}</h4>
      {ind.state === 'loading' && <p className="text-muted">Memuat referensi…</p>}
      {ind.state === 'error' && <p className="text-muted">Referensi indikator belum tersedia.</p>}
      {levels &&
        dimensions.map((d) => (
          <details key={d} className="rounded-lg border border-line bg-paper p-2">
            <summary className="cursor-pointer font-bold text-navy-900">{d}</summary>
            <IndicatorList levels={levels} scope={d} />
          </details>
        ))}
    </section>
  )
}

// Dropdown satu penilaian (mapel Diniyyah atau dimensi SEA). Nilai yang tampil selalu status dari server, kecuali selama isian ini sedang dikirim,
// sehingga kegagalan simpan otomatis mengembalikan pilihan lama.
export function StatusSelect({
  studentId,
  studentName,
  periodKey,
  cell,
  onAnnounce,
}: {
  studentId: number
  studentName: string
  periodKey: string
  cell: StatusCell
  onAnnounce: (msg: string, kind?: 'status' | 'alert') => void
}) {
  const fetcher = useFetcher<{ is_draft?: boolean; error?: string; message?: string }>()
  const handled = useRef<unknown>(null)
  const pending = fetcher.state === 'idle' ? undefined : (fetcher.json as { status?: StatusChoice } | undefined)?.status
  // Di sebagian browser, tombol panah pada dropdown tertutup memicu change di tiap langkah. Isian lewat keyboard
  // ditahan sebentar supaya hanya pilihan akhir yang dikirim; pilihan lewat klik/sentuh langsung dikirim.
  const [draft, setDraft] = useState<StatusChoice | ''>('')
  const viaKeys = useRef(false)
  const reverted = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const current: StatusLevel = pending === 'auto' ? (cell.system ?? '') : (pending ?? cell.status)
  const value = draft || current
  const commit = (next: StatusChoice) => {
    window.clearTimeout(timer.current)
    setDraft('')
    reverted.current = next === 'auto'
    if (next !== current) submitOverride(fetcher.submit, { periodKey, studentId, cell, status: next })
  }

  useEffect(() => {
    if (!fetcher.data || handled.current === fetcher.data) return
    handled.current = fetcher.data
    if (fetcher.data.error) onAnnounce(`Gagal menyimpan ${cell.scope} ${studentName}: ${fetcher.data.message ?? 'coba lagi.'}`, 'alert')
    else onAnnounce(`${reverted.current ? 'Isian dibatalkan' : 'Tersimpan'}: ${cell.scope} ${studentName}${fetcher.data.is_draft ? ' (draf bulan berjalan)' : ''}.`)
  }, [fetcher.data, onAnnounce, cell.scope, studentName])

  return (
    <select
      aria-label={`${cell.scope} untuk ${studentName}${cell.edited ? ', dikoreksi guru' : ''}`}
      value={value}
      aria-busy={fetcher.state !== 'idle'}
      onKeyDown={(e) => {
        viaKeys.current = true
        if (e.key === 'Enter' && draft) commit(draft)
      }}
      onPointerDown={() => {
        viaKeys.current = false
      }}
      onBlur={() => draft && commit(draft)}
      onChange={(e) => {
        const next = e.target.value as StatusChoice
        if (!viaKeys.current) return commit(next)
        setDraft(next)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => commit(next), 800)
      }}
      className={`w-32 rounded-lg border px-1.5 py-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-navy-700 ${toneClass(value === 'auto' ? (cell.system ?? '') : value)} ${
        fetcher.state !== 'idle' ? 'opacity-60' : ''
      }`}
    >
      <option value="" disabled>
        –
      </option>
      {statusLevelIds.map((l) => (
        <option key={l} value={l}>
          {statusLabel[l]}
        </option>
      ))}
      {cell.edited && <option value="auto">↺ {revertLabel(cell)}</option>}
    </select>
  )
}
