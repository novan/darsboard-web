import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFetcher, useRevalidator, useLoaderData, useNavigation, useSearchParams, type LoaderFunctionArgs, type ShouldRevalidateFunctionArgs } from 'react-router'
import { History, PenLine, Search, X } from 'lucide-react'
import type {
  BookCell,
  EditScope,
  Me,
  ProgressHistoryItem,
  ProgressIntervention,
  ProgressStatusResponse,
  ProgressStudent,
  StudentListResponse,
} from '../lib/api'
import { apiGet, periodContext, toFailure } from '../lib/backend.server'
import { useAutoRefresh } from '../lib/useAutoRefresh'
import { useLoad } from '../lib/useLoad'
import { finalGradesLabel, finalGradesNote, finalGradeView, fmtDateTime, historyActionLabel, normName, profileColumnsFor, ratioView, statusLabel, statusLabelOf, statusLevelIds } from '../lib/labels'
import { LevelDefinitions } from '../components/Recommendation'
import { ProgressTable, type ProgressGroup } from '../components/ProgressTable'
import { EntryPanel } from '../components/StatusEntry'
import { StatusEditor } from '../components/StatusEditor'
import { InterventionPanel } from '../components/InterventionPanel'
import { Select } from '../components/Select'
import { StudentHistory } from '../components/StudentHistory'
import { UnitPeriodBar } from '../components/UnitPeriodBar'
import { Badge, Button } from '../components/ui'

export async function loader({ request }: LoaderFunctionArgs) {
  const ctx = await periodContext(request)
  if (!ctx.ok) return { periods: null, error: ctx.failure }
  const params = new URL(request.url).searchParams
  const period = params.get('period') ?? ctx.period
  const [me, list, status] = await Promise.all([
    apiGet<Me>(request, '/api/me'),
    apiGet<StudentListResponse>(request, `/api/students?unit=${encodeURIComponent(ctx.unit)}&period=${encodeURIComponent(period)}`),
    apiGet<ProgressStatusResponse>(request, `/api/progress/status?period=${encodeURIComponent(period)}`),
  ])
  return {
    periods: ctx.periods,
    unit: ctx.unit,
    unmapped: me.ok && me.data.role === 'guru' && !me.data.mapped,
    period,
    list: list.ok ? list.data : null,
    listError: list.ok ? null : toFailure(list.error),
    status: status.ok ? status.data : null,
    statusError: status.ok ? null : toFailure(status.error),
  }
}

// Filter, pengelompokan, dan pencarian disaring di klien: perubahan query selain unit/periode tidak perlu memuat ulang
// data dari backend. Penyimpanan (fetcher action) dan muat ulang otomatis (URL sama) tetap memuat ulang.
export function shouldRevalidate({ currentUrl, nextUrl, formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  if (formMethod || currentUrl.href === nextUrl.href || currentUrl.pathname !== nextUrl.pathname) return defaultShouldRevalidate
  const dataKeys = ['unit', 'period']
  return dataKeys.some((k) => currentUrl.searchParams.get(k) !== nextUrl.searchParams.get(k)) ? defaultShouldRevalidate : false
}

type GroupBy = 'none' | 'status' | 'class' | 'grade'

const OVERALL_PENDING = 'Overall dihitung saat snapshot bulanan'

function gradeOf(className: string): string {
  const m = /^P(\d)/i.exec(className)
  return m ? `P${m[1]}` : ''
}

function classPermission(es: EditScope | undefined, className: string) {
  if (!es) return { all: false, homeroom: false, scopes: [] as { aspect: string; scope: string }[] }
  if (es.all) return { all: true, homeroom: true, scopes: [] }
  const c = es.classes[className]
  return { all: false, homeroom: !!c?.homeroom, scopes: c?.scopes ?? [] }
}

function canEdit(perm: ReturnType<typeof classPermission>, aspect: string, scope: string): boolean {
  return perm.all || perm.homeroom || perm.scopes.some((x) => x.aspect === aspect && x.scope === scope)
}

// Kelas tempat aktor (bukan manajemen) boleh mengisi minimal satu mapel Diniyyah atau dimensi SEA.
function fillableClasses(es: EditScope | undefined): string[] {
  return Object.entries(es?.classes ?? {})
    .filter(([, c]) => c.homeroom || c.scopes.some((x) => x.aspect !== 'akademik'))
    .map(([name]) => name)
}

export default function Progress() {
  const data = useLoaderData<typeof loader>()
  const loading = useNavigation().state === 'loading'
  useAutoRefresh()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  // Guru yang hanya mengisi satu kelas langsung melihat kelas itu.
  const [className, setClassName] = useState(() => {
    const mine = fillableClasses(data.status?.edit_scope)
    return mine.length === 1 && data.status?.students.some((s) => s.class === mine[0]) ? mine[0] : ''
  })
  const [openStudent, setOpenStudent] = useState<number | null>(null)
  const [entryWanted, setEntryWanted] = useState(false)
  const [entryStart, setEntryStart] = useState('')
  // Satu live region persisten untuk menyimpan/tersimpan (U7). Kegagalan dikumpulkan terpisah sampai ditutup, supaya
  // tidak tertimpa oleh simpanan berikutnya yang berhasil.
  const [live, setLive] = useState('')
  const [failures, setFailures] = useState<string[]>([])
  const announce = useCallback((msg: string, kind: 'status' | 'alert' = 'status') => {
    if (kind === 'alert') setFailures((f) => [...f, msg])
    else setLive(msg)
  }, [])

  const list = data.list
  const status = data.status
  const isSD = data.unit === 'SD'
  const hasProgress = !!(status && (status.snapshot || status.provisional))

  // Filter state lives in URL search params for shareable views (unit/period already there).
  const setParam = (key: string, value: string) => {
    const p = new URLSearchParams(params)
    if (value) p.set(key, value)
    else p.delete(key)
    setParams(p)
  }

  const statusParam = params.get('status') ?? ''
  const effectiveGrade = params.get('grade') ?? ''
  const effectiveSubject = params.get('subject') ?? ''
  // Overall hanya ada pada bulan beku (R8), jadi filter status mengikutinya (KTD9).
  const frozen = !!status?.snapshot
  const groupParam = params.get('group')

  // Progress cells come from the frozen snapshot or the running (provisional) month.
  const students: ProgressStudent[] = useMemo(() => {
    if (hasProgress && status) return status.students
    return []
  }, [hasProgress, status])

  const columns = status?.columns ?? []

  // Mode Isi status (KTD10): satu kelas dipilih dan aktor boleh mengisi minimal satu mapel Diniyyah atau dimensi SEA di
  // kelas itu. Akademik tetap hanya dikoreksi dari detail murid.
  const entryColumns = columns.filter((c) => c.aspect !== 'akademik').flatMap((c) => c.scopes.map((scope) => ({ aspect: c.aspect, scope })))
  const perm = classPermission(status?.edit_scope, className)
  const entryCells = className ? entryColumns.filter((c) => canEdit(perm, c.aspect, c.scope)) : []
  const es = status?.edit_scope
  const fillsSomewhere = !!es && (es.all || fillableClasses(es).length > 0)
  const entryMode = entryWanted && entryCells.length > 0
  // Selama mengisi, abaikan filter dan kelompok status: isian mengubah Overall sehingga baris bisa pindah atau hilang.
  const effectiveStatus = entryMode ? '' : statusParam
  const effectiveGroup: GroupBy =
    groupParam === 'class' || groupParam === 'grade' || (groupParam === 'status' && !entryMode) ? groupParam : 'none'

  const shown = useMemo(() => {
    const q = normName(query.trim())
    return students.filter((s) => {
      if (className && s.class !== className) return false
      if (q && !normName(s.name).includes(q)) return false
      if (effectiveStatus) {
        const match = frozen ? s.overall === effectiveStatus : s.cells.some((c) => c.status === effectiveStatus)
        if (!match) return false
      }
      if (effectiveGrade && gradeOf(s.class) !== effectiveGrade) return false
      return true
    })
  }, [students, className, query, effectiveStatus, effectiveGrade, frozen])

  const grades = useMemo(() => {
    const set = new Set<string>()
    for (const s of students) {
      const g = gradeOf(s.class)
      if (g) set.add(g)
    }
    return [...set].sort()
  }, [students])

  const classOptions = useMemo(
    () => [{ value: '', label: 'Semua kelas' }, ...[...new Set(students.map((s) => s.class))].sort().map((c) => ({ value: c, label: c }))],
    [students],
  )
  const gradeOptions = [{ value: '', label: 'Semua grade' }, ...grades.map((g) => ({ value: g, label: g }))]
  const subjectOptions = [
    { value: '', label: 'Semua mapel/dimensi' },
    ...columns.flatMap((c) => c.scopes.map((scope) => ({ value: `${c.aspect}|${scope}`, label: scope }))),
  ]
  const statusOptions = [{ value: '', label: 'Semua status' }, ...statusLevelIds.map((l) => ({ value: l, label: statusLabel[l] }))]
  const groupOptions = [
    { value: 'none', label: 'Tanpa pengelompokan' },
    ...(entryMode ? [] : [{ value: 'status', label: 'Progress Status' }]),
    { value: 'class', label: 'Kelas' },
    { value: 'grade', label: 'Grade' },
  ]

  const classStudents = students.filter((s) => s.class === className)
  const seaScopes = columns.find((c) => c.aspect === 'sea')?.scopes ?? []
  const seaFilled = (s: ProgressStudent, dims: string[]) => dims.every((d) => s.cells.some((c) => c.aspect === 'sea' && c.scope === d && c.status !== ''))
  const seaEntry = entryCells.filter((c) => c.aspect === 'sea').map((c) => c.scope)
  const seaDone = classStudents.filter((s) => seaFilled(s, seaEntry)).length
  // SEA selalu manual: per kelas yang boleh diisi aktor, berapa murid yang semua dimensinya (yang boleh ia isi) terisi.
  const seaClasses = classOptions
    .filter((o) => o.value)
    .map(({ value: name }) => {
      const p = classPermission(es, name)
      const dims = seaScopes.filter((d) => canEdit(p, 'sea', d))
      const inClass = students.filter((s) => s.class === name)
      return { name, dims, total: inClass.length, done: inClass.filter((s) => seaFilled(s, dims)).length }
    })
    .filter((c) => c.dims.length > 0)
  const openSea = (name: string) => {
    setClassName(name)
    setQuery('')
    if (effectiveGrade) setParam('grade', '')
    setEntryStart('sea')
    setEntryWanted(true)
  }

  if (!data.periods) {
    return (
      <p role="alert" className="rounded-lg border border-line bg-white p-4">
        {data.error.code === 'no_run'
          ? 'Belum ada hasil perhitungan. Jalankan sinkronisasi data terlebih dahulu, lalu muat ulang halaman ini.'
          : data.error.message}
      </p>
    )
  }

  if (data.unmapped) {
    return (
      <p role="status" className="rounded-lg border border-warn/30 bg-warn-bg p-4 text-sm font-semibold text-warn">
        Akun Anda belum dipetakan ke data guru. Hubungi manajemen.
      </p>
    )
  }

  const statusLevels = status?.levels ?? list?.status_levels ?? []
  const selectedPeriod = data.periods.periods.find((p) => p.key === data.period)
  const isTerm = selectedPeriod?.kind === 'term'
  const freezeButton = status?.freezable ? (
    <FreezeButton key={data.period} period={data.period} label={selectedPeriod?.label ?? data.period} onAnnounce={announce} />
  ) : null

  // Kelompok Progress Status: bila satu mapel/dimensi dipilih, ikut status di kolom itu; bila tidak, murid tampil di
  // setiap status yang ia miliki di kolom mana pun (tidak bergantung pada Overall, jadi berlaku juga di bulan berjalan).
  const [subjectAspect, subjectScope] = effectiveSubject.split('|')
  const groupsOf = (s: ProgressStudent): { key: string; label: string }[] => {
    if (effectiveGroup === 'status') {
      const cells = effectiveSubject ? s.cells.filter((c) => c.aspect === subjectAspect && c.scope === subjectScope) : s.cells
      const levels = [...new Set(cells.map((c) => c.status).filter((l) => l !== ''))]
      return (levels.length > 0 ? levels : ['' as const]).map((l) => ({
        key: l || 'none',
        label: subjectScope ? `${subjectScope} · ${statusLabelOf(l)}` : statusLabelOf(l),
      }))
    }
    const grade = gradeOf(s.class)
    if (effectiveGroup === 'grade') return [{ key: grade || '–', label: `Grade ${grade || '–'}` }]
    if (effectiveGroup === 'class') return [{ key: s.class, label: [grade && `Grade ${grade}`, s.class].filter(Boolean).join(' · ') }]
    return [{ key: 'all', label: '' }]
  }
  const groupMap = new Map<string, ProgressGroup>()
  for (const s of shown) {
    for (const g of groupsOf(s)) {
      if (!groupMap.has(g.key)) groupMap.set(g.key, { ...g, students: [] })
      groupMap.get(g.key)!.students.push(s)
    }
  }
  // Urutan kelompok status: level terendah dulu, "belum ada data" terakhir.
  const rank = (k: string) => {
    const i = (statusLevelIds as readonly string[]).indexOf(k)
    return i < 0 ? statusLevelIds.length : statusLevelIds.length - 1 - i
  }
  const groups = [...groupMap.values()].sort((a, b) => (effectiveGroup === 'status' ? rank(a.key) - rank(b.key) : a.key.localeCompare(b.key)))

  return (
    <div className="flex flex-col gap-4">
      <UnitPeriodBar periods={data.periods} unit={data.unit} period={data.period} loading={loading} />
      <p role="status" aria-live="polite" className="sr-only">
        {live}
      </p>
      {failures.length > 0 && (
        <div role="alert" className="fixed bottom-4 left-1/2 z-50 flex max-h-40 -translate-x-1/2 flex-col gap-1 overflow-y-auto rounded-lg border border-danger/30 bg-danger-bg px-4 py-2 text-sm font-semibold text-danger shadow-lg">
          {failures.map((m, i) => (
            <span key={i}>{m}</span>
          ))}
          <button type="button" className="self-end underline" onClick={() => setFailures([])}>
            Tutup
          </button>
        </div>
      )}

      {(data.listError || data.statusError) && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger-bg p-4 text-danger">
          {data.statusError?.message ?? data.listError?.message}
        </p>
      )}

      {!isSD && (
        <p className="rounded-lg border border-line bg-white p-4 text-sm text-muted">Progress Status belum tersedia untuk TK.</p>
      )}

      {isSD && isTerm && (
        <p className="rounded-lg border border-line bg-white p-4 text-sm text-muted">
          Progress Status disajikan per bulan. Pilih periode bulan untuk melihat status.
        </p>
      )}

      {isSD && !isTerm && status && !hasProgress && (
        <p className="rounded-lg border border-line bg-white p-4 text-sm text-muted">
          Belum ada snapshot Progress Status untuk periode {selectedPeriod?.label ?? data.period}. Snapshot dibekukan setiap bulan.
        </p>
      )}

      {isSD && !isTerm && !hasProgress && freezeButton}

      {isSD && !isTerm && hasProgress && (
        <div className={`flex flex-col gap-4 ${loading ? 'opacity-60 transition-opacity' : ''}`}>
          <section aria-labelledby="judul-progress" className="flex flex-wrap items-center gap-2">
            <h2 id="judul-progress" className="text-base font-extrabold text-navy-900">
              Progress Status {data.unit} <span className="font-semibold text-muted">· {students.length} murid · {selectedPeriod?.label}</span>
            </h2>
            {status?.provisional ? (
              <Badge tone="warn">berjalan · belum dibekukan</Badge>
            ) : (
              status?.frozen_at && <Badge tone="info">beku · {fmtDateTime(status.frozen_at)}</Badge>
            )}
            {freezeButton}
          </section>

          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-60 flex-1 flex-col gap-1 text-xs font-semibold text-muted">
              Cari murid
              <span className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ketik nama murid"
                  className="w-full rounded-lg border border-line bg-white py-2 pl-9 pr-3 text-sm font-normal text-ink"
                />
              </span>
            </label>
            <Select label="Kelas" value={className} groups={[{ label: 'Kelas', options: classOptions }]} onChange={setClassName} />
            <Select label={frozen ? 'Overall' : 'Memiliki status'} value={effectiveStatus} groups={[{ label: 'Status', options: statusOptions }]} onChange={(v) => setParam('status', v)} />
            <Select label="Grade" value={effectiveGrade} groups={[{ label: 'Grade', options: gradeOptions }]} onChange={(v) => setParam('grade', v)} />
            <Select label="Mapel/dimensi" value={effectiveSubject} groups={[{ label: 'Mapel/dimensi', options: subjectOptions }]} onChange={(v) => setParam('subject', v)} />
            <Select label="Pengelompokan" value={effectiveGroup} groups={[{ label: 'Pengelompokan', options: groupOptions }]} onChange={(v) => setParam('group', v === 'none' ? '' : v)} />
            {entryCells.length > 0 && (
              <Button type="button" variant={entryMode ? 'primary' : 'ghost'} aria-pressed={entryMode} onClick={() => {
                  setEntryStart('')
                  setEntryWanted(!entryMode)
                }}>
                <PenLine className="h-4 w-4" aria-hidden /> Isi status
              </Button>
            )}
          </div>
          {!className && fillsSomewhere && <p className="text-xs text-muted">Pilih satu kelas untuk mengisi Diniyyah dan SEA.</p>}
          {!entryMode && seaClasses.length > 0 && <SeaPrompt classes={seaClasses} period={selectedPeriod?.label ?? data.period} onOpen={openSea} />}

          <div className="flex flex-col-reverse gap-4 xl:flex-row xl:items-start">
            <section className="min-w-0 flex-1 overflow-hidden rounded-xl border border-line bg-white" aria-label="Tabel Progress Status">
              <p className="border-b border-line bg-paper px-4 py-2 text-sm text-muted" role="status">
                Menampilkan {shown.length} dari {students.length} murid
              </p>
              {shown.length === 0 ? (
                <p className="px-4 py-6 text-sm text-muted">Tidak ada murid yang cocok dengan pilihan ini.</p>
              ) : (
                <ProgressTable
                  columns={columns}
                  groups={groups}
                  highlight={effectiveSubject}
                  overallNote={frozen ? 'Belum ada data' : OVERALL_PENDING}
                  onOpen={setOpenStudent}
                  entry={entryMode ? { periodKey: data.period, keys: entryCells.map((c) => `${c.aspect}|${c.scope}`), startAspect: entryStart, onAnnounce: announce } : null}
                />
              )}
            </section>
            {entryMode && (
              <EntryPanel
                key={className}
                grade={gradeOf(className)}
                subjects={entryCells
                  .filter((c) => c.aspect === 'diniyyah')
                  .map(({ scope }) => ({
                    scope,
                    filled: classStudents.filter((s) => s.cells.some((c) => c.aspect === 'diniyyah' && c.scope === scope && c.status !== '')).length,
                  }))}
                dimensions={seaEntry}
                seaTotal={seaScopes.length}
                seaDone={seaDone}
                total={classStudents.length}
                provisional={!!status?.provisional}
              />
            )}
          </div>

          <LevelDefinitions levels={statusLevels} />
        </div>
      )}

      {openStudent != null && (
        <StudentDetail
          key={openStudent}
          id={openStudent}
          list={list ?? null}
          progress={students.find((x) => x.id === openStudent) ?? null}
          editScope={status?.edit_scope}
          period={data.period}
          provisional={!!status?.provisional}
          supportPeriod={data.periods.periods.find((p) => p.key === status?.support_period)?.label ?? status?.support_period ?? ''}
          onAnnounce={announce}
          onClose={() => setOpenStudent(null)}
        />
      )}
    </div>
  )
}

// Pengingat isian SEA: SEA tidak punya status otomatis, jadi tiap dimensi harus dipilih guru.
function SeaPrompt({
  classes,
  period,
  onOpen,
}: {
  classes: { name: string; dims: string[]; total: number; done: number }[]
  period: string
  onOpen: (className: string) => void
}) {
  const open = classes.filter((c) => c.done < c.total)
  const onlyOne = classes.every((c) => c.dims.length === 1) ? classes[0].dims[0] : ''
  return (
    <section aria-label="Isian SEA" className="rounded-xl border border-line bg-white px-4 py-3 text-sm">
      <h3 className="font-extrabold text-navy-900">
        {open.length > 0 ? `Social-Emotional-Adab ${period} belum lengkap` : `Social-Emotional-Adab ${period} sudah lengkap`}
      </h3>
      <p className="text-muted">
        SEA dinilai guru dari rubrik, tidak dihitung otomatis. Pilih status {onlyOne || 'tiap dimensi'} untuk setiap murid.
      </p>
      {open.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {open.map((c) => (
            <li key={c.name}>
              <Button type="button" variant="ghost" onClick={() => onOpen(c.name)}>
                <PenLine className="h-4 w-4" aria-hidden /> Isi {c.name}
                <span className="font-normal text-muted">
                  {c.done} dari {c.total} murid
                </span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

// Bekukan snapshot manual (R9): cadangan bila penjadwal gagal. Alasan penolakan dari backend ditampilkan apa adanya.
function FreezeButton({ period, label, onAnnounce }: { period: string; label: string; onAnnounce: (msg: string, kind?: 'status' | 'alert') => void }) {
  const fetcher = useFetcher<{ error?: string; message?: string }>()
  const { revalidate } = useRevalidator()
  // Aksi yang ditolak (4xx/5xx) tidak memuat ulang data sendiri, padahal bulan itu bisa jadi sudah beku.
  useEffect(() => {
    if (fetcher.data?.error) void revalidate()
  }, [fetcher.data, revalidate])
  const error = fetcher.data?.error ? (fetcher.data.message ?? 'Gagal membekukan snapshot.') : ''
  useEffect(() => {
    if (fetcher.data && !fetcher.data.error) onAnnounce(`Snapshot ${label} dibekukan.`)
  }, [fetcher.data, label, onAnnounce])
  const freeze = () => {
    if (!window.confirm(`Bekukan snapshot ${label}? Status sistem bulan ini akan dikunci dan Tier 2 dibuka otomatis untuk murid dengan Overall Needs Attention.`)) return
    fetcher.submit({ period_key: period }, { method: 'post', action: '/api/progress/snapshots/freeze', encType: 'application/json' })
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="ghost" onClick={freeze} disabled={fetcher.state !== 'idle'}>
        {fetcher.state !== 'idle' ? 'Membekukan…' : `Bekukan snapshot ${label}`}
      </Button>
      {error && (
        <span role="alert" className="text-xs font-semibold text-danger">
          {error}
        </span>
      )}
    </span>
  )
}

// Drawer detail murid: penilaian + editor, intervensi, riwayat singkat, profil belajar, nilai akhir GK, skor per mapel.
function StudentDetail({
  id,
  list,
  progress,
  editScope,
  period,
  provisional,
  supportPeriod,
  onAnnounce,
  onClose,
}: {
  id: number
  list: StudentListResponse | null
  progress: ProgressStudent | null
  editScope?: EditScope
  period: string
  provisional: boolean
  // Label bulan snapshot yang menentukan syarat Support Tier; kosong bila belum ada snapshot.
  supportPeriod: string
  onAnnounce: (msg: string, kind?: 'status' | 'alert') => void
  onClose: () => void
}) {
  const s = list?.students.find((x) => x.id === id)
  const profileMin = list?.reference.profile_min
  const profileCols = profileColumnsFor(list?.unit === 'SD')
  const [history, setHistory] = useState(false)
  const finalInfo = list?.final_grades_info
  const finalLabel = finalGradesLabel(finalInfo)
  const className = progress?.class ?? s?.class ?? ''
  const grade = gradeOf(className)
  const perm = classPermission(editScope, className)
  // Intervensi dan riwayat dimuat lewat fetch biasa (bukan loader rute), jadi dimuat ulang eksplisit setelah simpan/tutup.
  const [reload, setReload] = useState(0)
  const refresh = useCallback(() => setReload((n) => n + 1), [])
  const ivLoad = useLoad<{ interventions: ProgressIntervention[] }>(`/api/progress/interventions?student_id=${id}&r=${reload}`, { keepPrevious: true })
  const histLoad = useLoad<{ history: ProgressHistoryItem[] }>(`/api/progress/history?student_id=${id}&r=${reload}`, { keepPrevious: true })
  const openInterventions = (ivLoad.state === 'ok' ? ivLoad.data.interventions : []).filter((i) => !i.closed_at)
  // Fokus pindah ke drawer saat dibuka (kembali ke pembuka saat ditutup); Escape menutup.
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus()
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const cellAllow = (aspect: string, scope: string) => {
    if (canEdit(perm, aspect, scope)) return { ok: true, reason: '' }
    if (aspect === 'sea') return { ok: false, reason: scope === 'Adab' ? 'Diisi wali kelas atau guru Diniyyah.' : 'Diisi wali kelas.' }
    if (perm.scopes.length === 0) return { ok: false, reason: 'Anda tidak mengajar murid ini.' }
    return { ok: false, reason: 'Bukan mapel yang Anda ajar di kelas ini.' }
  }

  const cells = progress?.cells ?? []
  // Support Tier hanya untuk murid dengan Overall Needs Attention: tawarkan intervensi untuk mapel/dimensi Needs Attention
  // yang belum punya intervensi terbuka.
  const needsSupport = !!progress?.needs_support
  const needsAttentionCells = cells.filter(
    (c) => needsSupport && ivLoad.state === 'ok' && c.status === 'needs_attention' && !openInterventions.some((i) => i.aspect === c.aspect && i.scope === c.scope),
  )
  const [picked, setPicked] = useState('')
  const createKeys = needsAttentionCells.map((c) => `${c.aspect}|${c.scope}`)
  const firstWritable = needsAttentionCells.find((c) => cellAllow(c.aspect, c.scope).ok) ?? needsAttentionCells[0]
  const createFor = createKeys.includes(picked) ? picked : firstWritable ? `${firstWritable.aspect}|${firstWritable.scope}` : ''

  return (
    <>
      <div className="fixed inset-0 z-30 flex justify-end bg-black/30" onClick={onClose}>
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Detail murid"
          className="h-full w-full max-w-xl overflow-y-auto bg-white p-4 shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-navy-900">{s?.name ?? progress?.name ?? 'Detail murid'}</h2>
              <p className="text-sm text-muted">
                {className}
                {progress?.overall ? ` · Overall: ${statusLabel[progress.overall]}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setHistory(true)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-navy-700 hover:bg-navy-50 focus-visible:outline-2 focus-visible:outline-navy-700">
                <History className="h-3 w-3" aria-hidden /> Riwayat asesmen
              </button>
              <button ref={closeRef} onClick={onClose} aria-label="Tutup" className="rounded-lg p-1 hover:bg-navy-50 focus-visible:outline-2 focus-visible:outline-navy-700">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
          </div>
          {history && <StudentHistory id={id} onClose={() => setHistory(false)} />}
          <div className="flex flex-col gap-4 text-sm">
            {cells.length > 0 && (
              <section>
                <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">Progress Status</h3>
                <p className="mb-1 text-xs text-muted">
                  {perm.all
                    ? 'Klik penilaian untuk mengoreksi status atau mengisi SEA.'
                    : perm.homeroom
                      ? 'Wali kelas: semua penilaian kelas ini bisa diubah.'
                      : 'Klik penilaian yang boleh Anda ubah untuk mengoreksi status atau mengisi SEA.'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {cells.map((c) => {
                    const allow = cellAllow(c.aspect, c.scope)
                    return (
                      <StatusEditor
                        key={`${c.aspect}|${c.scope}`}
                        studentId={id}
                        periodKey={period}
                        grade={grade}
                        cell={c}
                        canEdit={allow.ok}
                        denyReason={allow.reason}
                        onAnnounce={onAnnounce}
                        onSaved={refresh}
                      />
                    )
                  })}
                </div>
              </section>
            )}

            <section className="flex flex-col gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted">Support Tier & intervensi</h3>
              {ivLoad.state === 'error' && <p className="text-xs text-danger">Gagal memuat intervensi.</p>}
              {ivLoad.state === 'ok' && !needsSupport && (
                <p className="text-xs text-muted">
                  {supportPeriod
                    ? `Support Tier hanya diisi untuk murid dengan Overall Needs Attention. Overall murid ini dari semua mapel dan dimensi pada snapshot ${supportPeriod} bukan Needs Attention.`
                    : 'Support Tier hanya diisi untuk murid dengan Overall Needs Attention. Overall ditetapkan saat snapshot bulanan dibekukan, dan belum ada snapshot.'}
                  {openInterventions.length > 0 && ' Intervensi yang masih terbuka di bawah bisa ditutup.'}
                </p>
              )}
              {ivLoad.state === 'ok' && needsSupport && openInterventions.length === 0 && createFor === '' && (
                <p className="text-xs text-muted">
                  Overall Needs Attention pada snapshot {supportPeriod}. Buka bulan itu untuk memilih mapel atau dimensi yang perlu intervensi.
                </p>
              )}
              {openInterventions.map((iv) => {
                const allow = cellAllow(iv.aspect, iv.scope)
                return (
                  <InterventionPanel
                    key={iv.id}
                    studentId={id}
                    aspect={iv.aspect}
                    scope={iv.scope}
                    initial={iv}
                    canEdit={allow.ok}
                    denyReason={allow.reason}
                    onAnnounce={onAnnounce}
                    onSaved={refresh}
                  />
                )
              })}
              {needsAttentionCells.length > 0 && (
                <div className="flex flex-col gap-2 rounded-lg border border-line p-3">
                  <p className="text-xs text-muted">Overall Needs Attention pada snapshot {supportPeriod}. Pilih mapel atau dimensi yang perlu intervensi:</p>
                  <div className="flex flex-wrap gap-2">
                    {needsAttentionCells.map((c) => {
                      const key = `${c.aspect}|${c.scope}`
                      const allow = cellAllow(c.aspect, c.scope)
                      return (
                        <label key={key} className="inline-flex items-center gap-1 text-xs font-semibold">
                          <input type="radio" name="createFor" checked={createFor === key} onChange={() => setPicked(key)} disabled={!allow.ok} />
                          {c.scope}
                          {!allow.ok && <span className="font-normal text-muted">({allow.reason})</span>}
                        </label>
                      )
                    })}
                  </div>
                  {createFor && (() => {
                    const [aspect, scope] = createFor.split('|')
                    const allow = cellAllow(aspect, scope)
                    return (
                      <InterventionPanel
                        key={`new-${createFor}`}
                        studentId={id}
                        aspect={aspect}
                        scope={scope}
                        canEdit={allow.ok}
                        denyReason={allow.reason}
                        onAnnounce={onAnnounce}
                        onSaved={refresh}
                      />
                    )
                  })()}
                </div>
              )}
            </section>

            {histLoad.state === 'ok' && histLoad.data.history.length > 0 && (
              <section>
                <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">Riwayat perubahan</h3>
                <ul className="flex flex-col gap-1 text-xs">
                  {histLoad.data.history.slice(0, 12).map((h) => (
                    <li key={h.id} className="rounded border border-line bg-paper px-2 py-1">
                      <span className="text-muted">{fmtDateTime(h.at)}</span> · {historyActionLabel(h.action)}
                      {h.scope_name ? ` · ${h.scope_name}` : ''}
                      {h.period_key ? ` · ${h.period_key}` : ''}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {provisional && (
              <p className="rounded-lg bg-warn-bg px-2 py-1 text-xs text-warn">
                Bulan berjalan: perubahan disimpan sebagai draf dan dilampirkan saat snapshot dibekukan.
              </p>
            )}

            {list?.unit === 'SD' && profileMin && (
              <section>
                <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">Profil belajar</h3>
                <dl className="grid grid-cols-2 gap-2">
                  {profileCols.map((c) => (
                    <div key={c.key} className="rounded border border-line p-2">
                      <dt className="text-xs text-muted">{c.label}</dt>
                      <dd className="font-semibold">{ratioView(s?.profile?.[c.key], profileMin[c.min]).text}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {s?.final_grades && Object.keys(s.final_grades).length > 0 && (
              <section>
                <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">{finalLabel}</h3>
                {finalGradesNote(finalInfo, period) && <p className="mb-1 text-xs text-muted">{finalGradesNote(finalInfo, period)}</p>}
                <ul className="flex flex-col gap-1">
                  {Object.entries(s.final_grades).map(([subject, fg]) => {
                    const v = finalGradeView(fg)
                    return (
                      <li key={subject} className="flex justify-between gap-2">
                        <span>{subject}</span>
                        <span className="text-muted">
                          {v.state === 'final' ? `${v.score ?? v.letter ?? '–'}${v.decision ? ` · ${v.decision}` : ''}` : v.state === 'pending' ? 'belum final' : v.state === 'empty' ? 'belum ada nilai' : 'tidak ada nilai akhir'}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
            {s?.subjects && Object.keys(s.subjects).length > 0 && (
              <section>
                <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-muted">Skor per mapel</h3>
                <ul className="flex flex-col gap-1">
                  {Object.entries(s.subjects).map(([name, cell]: [string, BookCell]) => (
                    <li key={name} className="flex justify-between gap-2">
                      <span>{name}</span>
                      <span className="text-muted">
                        {cell.source === 'gk' ? (cell.score != null ? `${Math.round(cell.score)}` : 'belum ada nilai') : cell.mean_level != null ? `level ${cell.mean_level.toFixed(1)}` : '–'}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </aside>
      </div>
    </>
  )
}
