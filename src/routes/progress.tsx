import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLoaderData, useNavigation, useSearchParams, type LoaderFunctionArgs, type ShouldRevalidateFunctionArgs } from 'react-router'
import { History, Search, X } from 'lucide-react'
import type {
  BookCell,
  EditScope,
  ProgressHistoryItem,
  ProgressIntervention,
  ProgressStatusResponse,
  ProgressStudent,
  StatusLevel,
  StudentListResponse,
} from '../lib/api'
import { apiGet, periodContext, toFailure } from '../lib/backend.server'
import { useAutoRefresh } from '../lib/useAutoRefresh'
import { useLoad } from '../lib/useLoad'
import { finalGradesLabel, finalGradesNote, finalGradeView, fmtDateTime, historyActionLabel, normName, overallText, profileColumnsFor, ratioView, statusLabel, statusTone } from '../lib/labels'
import { LevelDefinitions, OverallBadge, SupportTierBadge } from '../components/Recommendation'
import { StatusEditor } from '../components/StatusEditor'
import { InterventionPanel } from '../components/InterventionPanel'
import { Select } from '../components/Select'
import { StudentHistory } from '../components/StudentHistory'
import { UnitPeriodBar } from '../components/UnitPeriodBar'
import { Badge } from '../components/ui'

export async function loader({ request }: LoaderFunctionArgs) {
  const ctx = await periodContext(request)
  if (!ctx.ok) return { periods: null, error: ctx.failure }
  const params = new URL(request.url).searchParams
  const period = params.get('period') ?? ctx.period
  const [list, status] = await Promise.all([
    apiGet<StudentListResponse>(request, `/api/students?unit=${encodeURIComponent(ctx.unit)}&period=${encodeURIComponent(period)}`),
    apiGet<ProgressStatusResponse>(request, `/api/progress/status?period=${encodeURIComponent(period)}`),
  ])
  return {
    periods: ctx.periods,
    unit: ctx.unit,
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

type GroupBy = 'none' | 'status' | 'subject' | 'grade'

const ASPECTS = [
  { key: 'akademik', label: 'Akademik' },
  { key: 'diniyyah', label: 'Diniyyah' },
  { key: 'sea', label: 'Social-Emotional-Adab' },
] as const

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

export default function Progress() {
  const data = useLoaderData<typeof loader>()
  const loading = useNavigation().state === 'loading'
  useAutoRefresh()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [className, setClassName] = useState('')
  const [openStudent, setOpenStudent] = useState<number | null>(null)
  // Satu live region persisten untuk mengumumkan menyimpan/tersimpan/gagal/konflik (U7).
  const [live, setLive] = useState<{ msg: string; kind: 'status' | 'alert' }>({ msg: '', kind: 'status' })
  const announce = useCallback((msg: string, kind: 'status' | 'alert' = 'status') => setLive({ msg, kind }), [])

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

  const effectiveStatus = params.get('status') ?? ''
  const effectiveGrade = params.get('grade') ?? ''
  const effectiveSubject = params.get('subject') ?? ''
  const effectiveGroup = (params.get('group') as GroupBy | null) ?? 'none'

  // Progress cells come from the frozen snapshot or the running (provisional) month.
  const students: ProgressStudent[] = useMemo(() => {
    if (hasProgress && status) return status.students
    return []
  }, [hasProgress, status])

  const allScopes = useMemo(() => {
    const seen = new Map<string, string>()
    for (const s of students) for (const c of s.cells) if (!seen.has(`${c.aspect}|${c.scope}`)) seen.set(`${c.aspect}|${c.scope}`, c.scope)
    return [...seen.entries()].map(([k, name]) => ({ key: k, name }))
  }, [students])

  const shown = useMemo(() => {
    const q = normName(query.trim())
    return students.filter((s) => {
      if (className && s.class !== className) return false
      if (q && !normName(s.name).includes(q)) return false
      if (effectiveStatus) {
        if (effectiveStatus === 'needs_attention') {
          if (s.overall !== 'needs_attention' && s.needs_attention === 0) return false
        } else if (s.overall !== effectiveStatus) return false
      }
      if (effectiveGrade && gradeOf(s.class) !== effectiveGrade) return false
      if (effectiveSubject) {
        const [aspect, scope] = effectiveSubject.split('|')
        const cell = s.cells.find((c) => c.aspect === aspect && c.scope === scope)
        if (!cell || cell.status === '') return false
      }
      return true
    })
  }, [students, className, query, effectiveStatus, effectiveGrade, effectiveSubject])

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
  const subjectOptions = [{ value: '', label: 'Semua mapel/dimensi' }, ...allScopes.map((s) => ({ value: s.key, label: s.name }))]
  const statusOptions = [
    { value: '', label: 'Semua status' },
    { value: 'flourishing', label: 'Flourishing' },
    { value: 'on_track', label: 'On Track' },
    { value: 'developing', label: 'Developing' },
    { value: 'needs_attention', label: 'Needs Attention' },
  ]
  const groupOptions = [
    { value: 'none', label: 'Tanpa pengelompokan' },
    { value: 'status', label: 'Kelompokkan per Progress Status' },
    { value: 'subject', label: 'Kelompokkan per Mata Pelajaran' },
    { value: 'grade', label: 'Kelompokkan per Grade' },
  ]

  if (!data.periods) {
    return (
      <p role="alert" className="rounded-lg border border-line bg-white p-4">
        {data.error.code === 'no_run'
          ? 'Belum ada hasil perhitungan. Jalankan sinkronisasi data terlebih dahulu, lalu muat ulang halaman ini.'
          : data.error.message}
      </p>
    )
  }

  const statusLevels = status?.levels ?? list?.status_levels ?? []
  const selectedPeriod = data.periods.periods.find((p) => p.key === data.period)
  const isTerm = selectedPeriod?.kind === 'term'

  // Grouped rows: for status/grade groups each group holds whole students; for subject groups rows are (student, cell).
  type GroupCell = { aspect: string; scope: string; status: Exclude<StatusLevel, ''> }
  type Group = { key: string; label: string; rows: { s: ProgressStudent; cell?: GroupCell }[] }
  let groups: Group[] = []
  if (effectiveGroup === 'status' || effectiveGroup === 'grade') {
    const map = new Map<string, Group>()
    const order: string[] = []
    for (const s of shown) {
      const key = effectiveGroup === 'status' ? s.overall || 'none' : gradeOf(s.class) || '–'
      const label = effectiveGroup === 'status' ? overallText(s.overall, s.needs_attention) : `Grade ${key}`
      if (!map.has(key)) {
        map.set(key, { key, label, rows: [] })
        order.push(key)
      }
      map.get(key)!.rows.push({ s })
    }
    const rank = (k: string) => (k === 'needs_attention' ? 0 : k === 'developing' ? 1 : k === 'on_track' ? 2 : k === 'flourishing' ? 3 : 4)
    order.sort((a, b) => (effectiveGroup === 'status' ? rank(a) - rank(b) : a.localeCompare(b)))
    groups = order.map((k) => map.get(k)!)
  } else if (effectiveGroup === 'subject') {
    for (const sc of allScopes) {
      const [aspect, scope] = sc.key.split('|')
      const rows: Group['rows'] = []
      for (const s of shown) {
        const c = s.cells.find((x) => x.aspect === aspect && x.scope === scope)
        if (c && c.status !== '') rows.push({ s, cell: { aspect, scope, status: c.status } })
      }
      if (rows.length > 0) groups.push({ key: sc.key, label: sc.name, rows })
    }
  } else {
    groups = [{ key: 'all', label: '', rows: shown.map((s) => ({ s })) }]
  }

  return (
    <div className="flex flex-col gap-4">
      <UnitPeriodBar periods={data.periods} unit={data.unit} period={data.period} loading={loading} />
      <p role={live.kind} aria-live="polite" className="sr-only">
        {live.msg}
      </p>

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
            <Select label="Progress Status" value={effectiveStatus} groups={[{ label: 'Status', options: statusOptions }]} onChange={(v) => setParam('status', v)} />
            <Select label="Grade" value={effectiveGrade} groups={[{ label: 'Grade', options: gradeOptions }]} onChange={(v) => setParam('grade', v)} />
            <Select label="Mapel/dimensi" value={effectiveSubject} groups={[{ label: 'Mapel/dimensi', options: subjectOptions }]} onChange={(v) => setParam('subject', v)} />
            <Select label="Pengelompokan" value={effectiveGroup} groups={[{ label: 'Pengelompokan', options: groupOptions }]} onChange={(v) => setParam('group', v === 'none' ? '' : v)} />
          </div>

          <section className="overflow-hidden rounded-xl border border-line bg-white" aria-label="Tabel Progress Status">
            <p className="border-b border-line bg-paper px-4 py-2 text-sm text-muted" role="status">
              Menampilkan {shown.length} dari {students.length} murid
            </p>
            {shown.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted">Tidak ada murid yang cocok dengan pilihan ini.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                      <th scope="col" className="sticky left-0 z-10 bg-white px-4 py-2">Murid</th>
                      <th scope="col" className="px-2 py-2">Kelas</th>
                      {ASPECTS.map((a) => (
                        <th key={a.key} scope="col" className="border-l border-line px-2 py-2">{a.label}</th>
                      ))}
                      <th scope="col" className="border-l border-line px-2 py-2">Overall</th>
                      <th scope="col" className="border-l border-line px-2 py-2">Support Tier</th>
                      <th scope="col" className="px-4 py-2"><span className="sr-only">Detail</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((g) => (
                      <Fragment key={`g-${g.key}`}>
                        {g.label && (
                          <tr className="border-b border-line bg-paper">
                            <th colSpan={8} scope="colgroup" className="px-4 py-1.5 text-left text-xs font-extrabold text-navy-900">
                              {g.label} <span className="font-normal text-muted">({g.rows.length} murid)</span>
                            </th>
                          </tr>
                        )}
                        {g.rows.map(({ s, cell }, idx) => (
                          <tr key={`${g.key}-${s.id}-${idx}`} className="border-b border-line last:border-b-0 align-top">
                            <th scope="row" className="sticky left-0 z-10 bg-white px-4 py-2 text-left font-semibold">
                              <button onClick={() => setOpenStudent(s.id)} className="text-left text-navy-700 hover:underline focus-visible:outline-2 focus-visible:outline-navy-700">
                                {s.name}
                              </button>
                              <span className="sr-only">{` · ${s.class}`}</span>
                            </th>
                            <td className="whitespace-nowrap px-2 py-2 text-muted">{s.class}</td>
                            {cell ? (
                              <>
                                <td className="border-l border-line px-2 py-2" colSpan={5}>
                                  <Badge tone={statusTone[cell.status]}>{statusLabel[cell.status]}</Badge>
                                  <span className="ml-2 text-xs text-muted">{cell.scope}</span>
                                  {s.support_tier && <span className="ml-2"><SupportTierBadge tier={s.support_tier} compact /></span>}
                                </td>
                              </>
                            ) : (
                              ASPECTS.map((a) => {
                                const cells = s.cells.filter((c) => c.aspect === a.key)
                                return (
                                  <td key={a.key} className="border-l border-line px-2 py-1.5 align-top">
                                    {cells.length === 0 ? (
                                      <span className="text-xs text-muted">–</span>
                                    ) : (
                                      <div className="flex flex-wrap gap-1">
                                        {cells.map((c) => (
                                          <span key={c.scope} className="inline-flex items-center gap-1" title={`${c.scope}: ${c.status === '' ? 'Belum ada data' : statusLabel[c.status]}`}>
                                            <span className="text-[10px] text-muted">{c.scope}</span>
                                            <span className="sr-only">: </span>
                                            <Badge tone={c.status === '' ? 'neutral' : statusTone[c.status]}>
                                              {c.status === '' ? '–' : statusLabel[c.status]}
                                              {c.edited ? ' · koreksi' : ''}
                                            </Badge>
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </td>
                                )
                              })
                            )}
                            {!cell && (
                              <>
                                <td className="border-l border-line px-2 py-2">
                                  <span title={overallText(s.overall, s.needs_attention)}>
                                    <OverallBadge level={s.overall} needs={s.needs_attention} />
                                  </span>
                                </td>
                                <td className="border-l border-line px-2 py-2">
                                  {s.support_tier ? <SupportTierBadge tier={s.support_tier} compact /> : <span className="text-muted">–</span>}
                                </td>
                              </>
                            )}
                            <td className="px-4 py-2 text-right">
                              <button
                                onClick={() => setOpenStudent(s.id)}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-navy-700 hover:bg-navy-50 focus-visible:outline-2 focus-visible:outline-navy-700"
                              >
                                <History className="h-3 w-3" aria-hidden /> Detail
                              </button>
                            </td>
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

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
          onAnnounce={announce}
          onClose={() => setOpenStudent(null)}
        />
      )}
    </div>
  )
}

// Drawer detail murid: sel status + editor, intervensi, riwayat singkat, profil belajar, nilai akhir GK, skor per sel.
function StudentDetail({
  id,
  list,
  progress,
  editScope,
  period,
  provisional,
  onAnnounce,
  onClose,
}: {
  id: number
  list: StudentListResponse | null
  progress: ProgressStudent | null
  editScope?: EditScope
  period: string
  provisional: boolean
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
  const allInterventions = ivLoad.state === 'ok' ? ivLoad.data.interventions : []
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
    if (perm.all || perm.homeroom) return { ok: true, reason: '' }
    if (perm.scopes.some((x) => x.aspect === aspect && x.scope === scope)) return { ok: true, reason: '' }
    if (perm.scopes.length === 0) return { ok: false, reason: 'Anda tidak mengajar murid ini.' }
    return { ok: false, reason: 'Bukan mapel yang Anda ajar di kelas ini.' }
  }

  const cells = progress?.cells ?? []
  // Sel Needs Attention (Akademik/Diniyyah) tanpa intervensi terbuka: tawarkan buat intervensi (mis. bulan berjalan).
  const needsAttentionCells = cells.filter(
    (c) => (c.aspect === 'akademik' || c.aspect === 'diniyyah') && c.status === 'needs_attention' && !openInterventions.some((i) => i.aspect === c.aspect && i.scope === c.scope),
  )
  const [createFor, setCreateFor] = useState<string>(needsAttentionCells.length > 0 ? `${needsAttentionCells[0].aspect}|${needsAttentionCells[0].scope}` : '')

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
                {progress?.overall ? ` · Overall: ${overallText(progress.overall, progress.needs_attention)}` : ''}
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
                    ? 'Klik sel untuk mengoreksi status atau mengisi SEA.'
                    : perm.homeroom
                      ? 'Wali kelas: semua sel kelas ini bisa diubah.'
                      : 'Klik sel yang boleh Anda ubah untuk mengoreksi status atau mengisi SEA.'}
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
              {ivLoad.state === 'ok' && allInterventions.length === 0 && createFor === '' && (
                <p className="text-xs text-muted">Belum ada intervensi. Murid ini belum punya sel Needs Attention pada Akademik/Diniyyah.</p>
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
                  <p className="text-xs text-muted">Sel Needs Attention tanpa intervensi terbuka:</p>
                  <div className="flex flex-wrap gap-2">
                    {needsAttentionCells.map((c) => {
                      const key = `${c.aspect}|${c.scope}`
                      const allow = cellAllow(c.aspect, c.scope)
                      return (
                        <label key={key} className="inline-flex items-center gap-1 text-xs font-semibold">
                          <input type="radio" name="createFor" checked={createFor === key} onChange={() => setCreateFor(key)} disabled={!allow.ok} />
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
