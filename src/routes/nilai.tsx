import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLoaderData, useNavigation, type LoaderFunctionArgs } from 'react-router'
import { History, Search, X } from 'lucide-react'
import type { BookCell, BookColumn, FinalGrade, Period, StudentListItem } from '../lib/api'
import { studentListLoader } from '../lib/studentList.server'
import { useAutoRefresh } from '../lib/useAutoRefresh'
import { defaultProfileMin, finalGradeView, groupLabel, groupRank, groupsFor, normName, profileColumnsFor, studentGroup, tierRule, type FinalGradeView, type StudentGroup, finalGradesLabel, finalGradesNote } from '../lib/labels'
import { GroupBadge, TierGuides } from '../components/Recommendation'
import { ProfileValue } from '../components/ProfileValue'
import { Select } from '../components/Select'
import { StudentHistory } from '../components/StudentHistory'
import { UnitPeriodBar } from '../components/UnitPeriodBar'

// Rekap nilai: semua mapel dan area semua murid dalam satu tabel (permintaan Ms Mufi, rapat 26 Okt 2026).
// Datanya sama dengan daftar murid; halaman ini hanya menampilkannya lebar.
export const loader = (args: LoaderFunctionArgs) => studentListLoader(args)

type GroupFilter = '' | StudentGroup
type Sort = 'class' | 'tier'
const fmtScore = (v: number) => new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(v)

// Ambang 75 hanya penanda tampilan atas rata-rata tugas; bukan KKM resmi dan bukan dasar tier.
// Dibandingkan dengan angka yang tampil (dibulatkan): skor 74,6 tampil "75" dan tidak boleh ditandai di bawah 75.
const belowAvg = (c: BookCell | undefined, limit: number) => c?.score != null && Math.round(c.score) < limit

// Baris nilai akhir (GK) di dalam sel dan panel. Gaya netral: tanpa merah dan tanpa garis bawah.
function finalText(v: FinalGradeView): string {
  if (v.state === 'none') return 'tidak ada nilai akhir'
  if (v.state === 'pending') return 'belum final'
  if (v.state === 'empty') return 'belum ada nilai'
  const value = v.score != null ? (v.letter ? `${v.score} (${v.letter})` : v.score) : (v.letter ?? 'tanpa nilai')
  return v.decision ? `${value} · ${v.decision}` : value
}

// Hanya id dan nama kolom yang disimpan; murid dan sel dibaca dari data terbaru supaya panel tidak basi setelah revalidasi.
type Open = { studentId: number; colName: string }

function Cell({
  s,
  col,
  cell,
  behind,
  limit,
  levelLabel,
  fg,
  finalLabel,
  term,
  onOpen,
}: {
  s: StudentListItem
  col: BookColumn
  cell?: BookCell
  behind: boolean
  limit: number
  levelLabel: (o?: number) => string
  fg?: FinalGrade
  finalLabel: string
  term: boolean
  onOpen: (o: Open, trigger: HTMLElement) => void
}) {
  const showFinal = term && col.source === 'gk'
  if (!cell) {
    return (
      <td className="border-l border-line px-2 py-1.5 text-center align-top text-[11px] text-muted">
        tidak ada data
        {showFinal && <FinalLine fg={fg} label={finalLabel} />}
      </td>
    )
  }
  const low = belowAvg(cell, limit)
  const unit = col.source === 'gk' ? 'standar' : 'pelajaran'
  const noScore = col.source === 'gk' && cell.score == null
  const main = col.source === 'gk' ? (cell.score != null ? fmtScore(cell.score) : '') : levelLabel(cell.level)
  const label = [
    `${s.name}, ${col.name}`,
    noScore ? 'belum ada nilai tugas' : main,
    low ? `rata-rata tugas di bawah ${limit}` : '',
    `${cell.at_ref} dari ${cell.obs} ${unit} di level acuan`,
    behind ? 'tertinggal' : '',
    'buka detail',
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <td className={`border-l border-line p-0 align-top ${behind ? 'bg-warn-bg' : ''}`}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={label}
        onClick={(e) => onOpen({ studentId: s.id, colName: col.name }, e.currentTarget)}
        className="block h-full w-full min-w-[96px] px-2 py-1.5 text-center hover:bg-navy-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-navy-700"
      >
        {noScore ? (
          <span className="block text-[11px] font-semibold leading-tight text-muted">belum ada nilai tugas</span>
        ) : (
          <span className={`block whitespace-nowrap tabular-nums ${low ? 'font-extrabold text-danger underline decoration-2' : 'font-semibold'}`}>
            {main}
            {low && <span className="sr-only"> (rata-rata tugas di bawah {limit})</span>}
          </span>
        )}
        <span className="block whitespace-nowrap text-[11px] text-muted">
          {cell.at_ref}/{cell.obs}
          {behind && (
            <>
              {' '}
              <span aria-hidden>↓</span>
              <span className="sr-only">tertinggal</span>
            </>
          )}
        </span>
        {showFinal && <FinalLine fg={fg} label={finalLabel} />}
      </button>
    </td>
  )
}

function FinalLine({ fg, label }: { fg?: FinalGrade; label: string }) {
  const v = finalGradeView(fg)
  return (
    <span className="mt-1 block border-t border-dashed border-line pt-1 text-[11px] leading-tight text-ink">
      <span className="block text-[10px] font-bold uppercase tracking-wide text-muted">{label}</span>
      <span className={v.state === 'final' ? 'font-semibold' : 'text-muted'}>{finalText(v)}</span>
    </span>
  )
}

// Detail satu sel. Dibuka hanya lewat klik atau Enter/Spasi pada tombol sel; ditutup dengan Esc, klik di luar, atau tombol tutup.
// Di layar sempit tampil sebagai panel bawah selebar layar.
function CellPanel({
  student,
  col,
  limit,
  gkLevel,
  refRubric,
  levelLabel,
  finalLabel,
  term,
  onClose,
}: {
  student: StudentListItem
  col: BookColumn
  limit: number
  gkLevel: string
  refRubric: string
  levelLabel: (o?: number) => string
  finalLabel: string
  term: boolean
  onClose: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  // onClose dibuat ulang tiap render induk (termasuk revalidasi otomatis); lewat ref supaya fokus dan pendengar Esc
  // dipasang sekali saat panel dibuka dan fokus pengguna tidak ditarik kembali ke dialog.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  useEffect(() => {
    box.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const cell = student.subjects[col.name]
  const behind = student.behind_scopes.includes(col.name)
  const fg = student.final_grades?.[col.name]
  const isGK = col.source === 'gk'
  const low = belowAvg(cell, limit)
  return (
    <>
      <div className="fixed inset-0 z-20" aria-hidden onClick={onClose} />
      <div
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-label={`Detail ${col.name} untuk ${student.name}`}
        className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg rounded-t-2xl border border-line bg-white p-4 shadow-2xl outline-none sm:bottom-4 sm:rounded-2xl"
      >
        <div className="mb-2 flex items-start justify-between gap-3">
          <div>
            <p className="text-base font-extrabold text-navy-900">{col.name}</p>
            <p className="text-sm text-muted">
              {student.name} · {student.class}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs font-bold text-navy-700 hover:bg-navy-50 focus-visible:outline-2 focus-visible:outline-navy-700"
          >
            <X className="h-3 w-3" aria-hidden /> Tutup
          </button>
        </div>
        <dl className="flex flex-col gap-1.5 text-sm">
          {isGK ? (
            <>
              <div>
                <dt className="inline font-semibold text-muted">Rata-rata tugas: </dt>
                <dd className="inline">
                  {cell?.score != null ? (
                    <>
                      <strong>{fmtScore(cell.score)}</strong> dari {cell.scored} tugas bernilai
                      {low && <span className="font-semibold text-danger"> (di bawah {limit})</span>}
                    </>
                  ) : (
                    'belum ada nilai tugas pada periode ini'
                  )}
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold text-muted">Penguasaan standar: </dt>
                <dd className="inline">
                  {cell ? `${cell.at_ref} dari ${cell.obs} standar di level ${gkLevel} ke atas` : 'tidak ada standar yang dinilai'}
                </dd>
              </div>
            </>
          ) : (
            <>
              <div>
                <dt className="inline font-semibold text-muted">Level tengah (median): </dt>
                <dd className="inline">{cell ? levelLabel(cell.level) : '–'}</dd>
              </div>
              <div>
                <dt className="inline font-semibold text-muted">Pelajaran: </dt>
                <dd className="inline">{cell ? `${cell.at_ref} dari ${cell.obs} pelajaran di level ${refRubric} ke atas` : 'tidak ada pelajaran yang dinilai'}</dd>
              </div>
            </>
          )}
          <div>
            <dt className="inline font-semibold text-muted">Status: </dt>
            <dd className="inline">{behind ? 'tertinggal pada mapel/area ini (tanda ↓)' : 'tidak tertinggal'}</dd>
          </div>
          {term && isGK && (
            <div className="mt-1 border-t border-dashed border-line pt-1.5">
              <dt className="inline font-semibold text-muted">{finalLabel}: </dt>
              <dd className="inline">{finalText(finalGradeView(fg))}</dd>
            </div>
          )}
        </dl>
      </div>
    </>
  )
}

// Term terdekat dengan periode bulan yang sedang dilihat (yang beririsan, atau yang jaraknya paling dekat).
function nearestTerm(terms: Period[], cur: Period): Period | undefined {
  const day = 86_400_000
  const gap = (t: Period) => {
    const a = Date.parse(cur.start)
    const b = Date.parse(cur.end)
    const ts = Date.parse(t.start)
    const te = Date.parse(t.end)
    if (te < a) return (a - te) / day
    if (ts > b) return (ts - b) / day
    return 0
  }
  return [...terms].sort((x, y) => gap(x) - gap(y) || Date.parse(y.start) - Date.parse(x.start))[0]
}

export default function Nilai() {
  const data = useLoaderData<typeof loader>()
  const loading = useNavigation().state === 'loading'
  useAutoRefresh()
  const [className, setClassName] = useState('')
  const [group, setGroup] = useState<GroupFilter>('')
  const [sort, setSort] = useState<Sort>('class')
  const [query, setQuery] = useState('')
  const [openStudent, setOpenStudent] = useState<number | null>(null)
  const [openCell, setOpenCell] = useState<Open | null>(null)
  const trigger = useRef<HTMLElement | null>(null)

  const list = data.periods ? data.list : null
  const limit = list?.reference.kkm ?? 75
  const levels = useMemo(() => new Map((list?.reference.levels ?? []).map((l) => [l.order, l.label])), [list])
  const levelLabel = (o?: number) => (o == null ? '–' : (levels.get(o) ?? `Level ${o}`))
  const isSD = list?.unit === 'SD'
  const term = list?.period.kind === 'term'
  const finalInfo = list?.final_grades_info
  const finalLabel = finalGradesLabel(finalInfo)
  const groupList = groupsFor(!!isSD)
  const activeGroup: GroupFilter = group !== '' && !groupList.includes(group) ? '' : group

  const shown = useMemo(() => {
    if (!list) return [] as StudentListItem[]
    const q = normName(query.trim())
    const rows = list.students.filter((s) => (!className || s.class === className) && (activeGroup === '' || studentGroup(s) === activeGroup) && (!q || normName(s.name).includes(q)))
    if (sort === 'tier') {
      return [...rows].sort(
        (a, b) => groupRank[studentGroup(b)] - groupRank[studentGroup(a)] || b.behind - a.behind || a.class.localeCompare(b.class) || a.name.localeCompare(b.name, 'id'),
      )
    }
    return rows
  }, [list, className, activeGroup, sort, query])

  const close = () => {
    setOpenCell(null)
    if (trigger.current?.isConnected) trigger.current.focus()
  }
  const panelStudent = openCell && list ? list.students.find((s) => s.id === openCell.studentId) : undefined
  const panelCol = openCell && list ? list.columns.find((c) => c.name === openCell.colName) : undefined

  if (!data.periods) {
    return (
      <p role="alert" className="rounded-lg border border-line bg-white p-4">
        {data.error.code === 'no_run'
          ? 'Belum ada hasil perhitungan. Jalankan sinkronisasi data terlebih dahulu, lalu muat ulang halaman ini.'
          : data.error.message}
      </p>
    )
  }

  const gkCols = list?.columns.filter((c) => c.source === 'gk') ?? []
  const skCols = list?.columns.filter((c) => c.source === 'skolu') ?? []
  const cols = [...gkCols, ...skCols]
  const classOptions = list ? [{ value: '', label: 'Semua kelas' }, ...list.classes.map((c) => ({ value: c, label: c }))] : []
  const groupOptions = [{ value: '', label: isSD ? 'Semua tier dan status' : 'Semua status' }, ...groupList.map((g) => ({ value: g, label: groupLabel(g, !!isSD) }))]
  const refRubric = levelLabel(list?.reference.rubric_order)
  const rule = tierRule(list?.reference.tier2_min_scopes ?? 2)
  const profileMin = list?.reference.profile_min ?? defaultProfileMin
  const nearTerm = list && !term && isSD ? nearestTerm(data.periods.periods.filter((p) => p.kind === 'term'), list.period) : undefined
  // Kolom profil: SD punya empat, TK dua. Kolom "Rata-rata tugas < 75" berdiri sendiri di luar grup proses belajar.
  const profileCols = profileColumnsFor(!!isSD)

  return (
    <div className="flex flex-col gap-4">
      <UnitPeriodBar periods={data.periods} unit={data.unit} period={data.period} loading={loading} />

      {data.error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger-bg p-4 text-danger">
          {data.error.message}
        </p>
      )}

      {list && (
        <div className={`flex flex-col gap-4 ${loading ? 'opacity-60 transition-opacity' : ''}`}>
          <section aria-labelledby="judul-rekap">
            <h2 id="judul-rekap" className="text-base font-extrabold text-navy-900">
              Rekap nilai {list.unit} <span className="font-semibold text-muted">· {list.period.label}</span>
            </h2>
            <p className="mt-1 text-xs text-muted">
              Angka besar = rata-rata tugas (mapel akademik) atau level rubrik (area Skolu); <strong>merah bergaris bawah</strong> = rata-rata tugas di bawah{' '}
              {limit}. Angka kecil <em>x/y</em> = standar atau pelajaran di level acuan. Tanda <strong>↓</strong> memakai standar yang sama dengan kelas
              paralel, sedangkan angka kecil menghitung semua standar murid, jadi keduanya boleh tidak sejalan.
              {term && isSD && ' Baris "Nilai akhir (GK)" tidak memengaruhi tier.'}
            </p>
            {isSD && term && finalInfo?.scope === 'enclosing' && (
              <p role="note" className="mt-1 rounded-lg border border-warn/30 bg-warn-bg px-3 py-2 text-xs text-warn">
                {finalGradesNote(finalInfo, list.period.label)}
              </p>
            )}
            {isSD && term && !finalInfo && (
              <p role="note" className="mt-1 text-xs text-muted">
                Nilai akhir GK belum tersedia: Guru Kreator belum memiliki sesi akademik yang mencakup {list.period.label}.
              </p>
            )}
            {isSD && !term && (
              <p role="note" className="mt-1 text-xs text-muted">
                Nilai akhir GK hanya tersedia untuk periode Term.{' '}
                {nearTerm && (
                  <Link to={`/nilai?unit=${list.unit}&period=${encodeURIComponent(nearTerm.key)}`} className="font-bold text-navy-700 underline">
                    Lihat {nearTerm.label}
                  </Link>
                )}
              </p>
            )}
            <details className="mt-2 rounded-lg border border-line bg-white px-3 py-2 text-xs text-muted">
              <summary className="cursor-pointer text-sm font-bold text-navy-700 focus-visible:outline-2 focus-visible:outline-navy-700">
                Cara membaca tabel ini
              </summary>
              <div className="mt-2 flex flex-col gap-2">
                {gkCols.length > 0 && (
                  <p>
                    <strong>Mapel akademik (Guru Kreator).</strong> Angka besar = rata-rata nilai tugas yang jatuh tempo pada periode ini. Angka merah
                    bergaris bawah = rata-rata tugas di bawah {limit}; ini hanya penanda tampilan, bukan KKM resmi dan bukan dasar tier. Angka kecil = standar di
                    level {list.reference.gk_level} ke atas dari semua standar yang sudah dinilai sampai akhir periode.
                  </p>
                )}
                {skCols.length > 0 && (
                  <p>
                    <strong>Area rubrik (Skolu).</strong> Level tengah (median) pelajaran-pelajarannya; angka kecil = pelajaran di level {refRubric} ke atas dari
                    pelajaran yang sudah dinilai.
                  </p>
                )}
                <p>
                  <strong>Tanda ↓ dan angka kecil.</strong> Tanda ↓ berarti murid tertinggal menurut standar yang sama dengan yang dibandingkan antar kelas
                  paralel; angka kecil menghitung semua standar yang sudah dinilai pada murid itu. Karena dasarnya berbeda, sebuah sel bisa punya angka kecil
                  rendah tanpa tanda ↓.
                </p>
                {isSD ? (
                  <p>
                    <strong>Usulan tier.</strong> Hanya dari mapel akademik GK: Tier 1 {rule.tier1}, Tier 2+ {rule.tier2}. Area rubrik (termasuk Adab) dan murid TK
                    tidak diberi tier; tertinggal di sana tampil sebagai "Tertinggal (tanpa tier)". Tier 3 tidak pernah dari data. Rata-rata tugas di bawah {limit}
                    dan nilai akhir bukan dasar tier.
                  </p>
                ) : (
                  <p>
                    <strong>Murid TK</strong> tidak diberi tier; status hanya Di level acuan, Tertinggal, atau Belum cukup data.
                  </p>
                )}
                <p>
                  <strong>Proses belajar.</strong> Persen hanya tampil bila datanya cukup ({profileMin.days} hari tercatat untuk kehadiran dan tepat waktu
                  {isSD ? `; ${profileMin.tasks} tugas untuk tugas sudah dinilai; ${profileMin.lessons} pelajaran untuk Adab` : ''}); di bawah itu tampil <em>n/d</em> dengan
                  pembilang/penyebutnya.
                </p>
                {isSD && (
                  <p>
                    <strong>{finalLabel}.</strong>{' '}
                    {term
                      ? (finalInfo?.scope === 'enclosing' ? 'Nilai berjalan sesi akademik yang mencakup term ini, bukan nilai akhir term. ' : '') +
                        'Baris terpisah di sel mapel, dicetak oleh Guru Kreator. "Tuntas" atau "tidak tuntas (GK)" adalah keputusan GK, bukan hitungan dashboard; belum final tidak ditampilkan sebagai angka. Nilai akhir tidak memengaruhi tier, dan "rata-rata tugas di bawah ' +
                        limit +
                        '" serta "tidak tuntas (GK)" berasal dari dasar berbeda sehingga boleh tidak sejalan.'
                      : 'Nilai akhir GK hanya tersedia untuk periode Term.'}
                  </p>
                )}
                <p>
                  <strong>Detail sel.</strong> Klik sel (atau tekan Enter/Spasi saat sel terfokus) untuk melihat rata-rata dan jumlah tugas, standar di level
                  acuan, dan status; tutup dengan Esc, klik di luar, atau tombol Tutup.
                </p>
              </div>
            </details>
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
            <Select
              label={isSD ? 'Tier' : 'Status'}
              value={activeGroup}
              groups={[{ label: isSD ? 'Usulan tier dan status' : 'Status', options: groupOptions }]}
              onChange={(v) => setGroup(v as GroupFilter)}
            />
            <Select
              label="Urutkan"
              value={sort}
              groups={[
                {
                  label: 'Urutkan',
                  options: [
                    { value: 'class', label: 'Kelas, lalu nama' },
                    { value: 'tier', label: isSD ? 'Tier tertinggi dulu' : 'Yang tertinggal dulu' },
                  ],
                },
              ]}
              onChange={(v) => setSort(v as Sort)}
            />
          </div>

          <section className="overflow-hidden rounded-xl border border-line bg-white" aria-label="Rekap nilai">
            <p className="border-b border-line bg-paper px-4 py-2 text-sm text-muted" role="status">
              Menampilkan {shown.length} dari {list.counts.total} murid
            </p>
            {shown.length === 0 || cols.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted">
                {cols.length === 0 ? 'Belum ada nilai atau penilaian pada periode ini.' : 'Tidak ada murid yang cocok dengan pilihan ini.'}
              </p>
            ) : (
              <div className="relative max-h-[75vh] overflow-auto">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 z-10 bg-white">
                    <tr className="text-xs uppercase tracking-wide text-muted">
                      <th rowSpan={2} className="sticky left-0 z-10 w-[160px] min-w-[160px] max-w-[160px] border-b border-line bg-white px-3 py-2 text-left">
                        Murid
                      </th>
                      <th rowSpan={2} className="sticky left-[160px] z-10 hidden min-w-[120px] border-b border-line bg-white px-2 py-2 text-left md:table-cell">
                        {isSD ? 'Usulan tier' : 'Status'}
                      </th>
                      {gkCols.length > 0 && (
                        <th colSpan={gkCols.length} className="border-l border-line px-2 pt-2 text-center">
                          Mapel akademik
                        </th>
                      )}
                      {skCols.length > 0 && (
                        <th colSpan={skCols.length} className="border-l border-line px-2 pt-2 text-center">
                          Rubrik
                        </th>
                      )}
                      <th colSpan={profileCols.length} className="border-l border-line px-2 pt-2 text-center">
                        Proses belajar
                      </th>
                      {isSD && (
                        <th rowSpan={2} className="min-w-[96px] border-b border-l border-line px-2 py-2 text-center normal-case tracking-normal">
                          Rata-rata tugas &lt; {limit}
                          <span className="block text-[10px] font-normal">jumlah mapel</span>
                        </th>
                      )}
                      <th rowSpan={2} className="border-b border-line px-2 py-2">
                        <span className="sr-only">Riwayat</span>
                      </th>
                    </tr>
                    <tr className="text-xs text-muted">
                      {cols.map((c) => (
                        <th key={c.name} scope="col" className="min-w-[96px] border-b border-l border-line px-2 py-1.5 text-center font-bold normal-case">
                          {c.name}
                          <span className="block text-[10px] font-normal">
                            {c.source === 'gk' ? 'rata-rata tugas · x/y standar' : 'level · x/y pelajaran'}
                          </span>
                        </th>
                      ))}
                      {profileCols.map((c, i) => (
                        <th key={c.key} scope="col" className={`border-b px-2 py-1.5 text-center font-bold normal-case ${i === 0 ? 'border-l border-line' : 'border-line'}`}>
                          {c.label}
                          <span className="block text-[10px] font-normal">{c.unit}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((s) => {
                      const behind = new Set(s.behind_scopes)
                      const lowCount = gkCols.filter((c) => belowAvg(s.subjects[c.name], limit)).length
                      return (
                        <tr key={s.id} className="border-b border-line last:border-b-0 hover:bg-paper">
                          <th scope="row" className="sticky left-0 z-[1] w-[160px] min-w-[160px] max-w-[160px] bg-white px-3 py-1.5 text-left font-semibold">
                            <span className="block break-words">{s.name}</span>
                            <span className="block text-xs font-normal text-muted">{s.class}</span>
                            <span className="mt-1 block md:hidden">
                              <GroupBadge s={s} isSD={!!isSD} compact />
                            </span>
                          </th>
                          <td className="sticky left-[160px] z-[1] hidden bg-white px-2 py-1.5 md:table-cell">
                            <GroupBadge s={s} isSD={!!isSD} compact />
                          </td>
                          {cols.map((c) => (
                            <Cell
                              key={c.name}
                              s={s}
                              col={c}
                              cell={s.subjects[c.name]}
                              behind={behind.has(c.name)}
                              limit={limit}
                              levelLabel={levelLabel}
                              fg={s.final_grades?.[c.name]}
                              finalLabel={finalLabel}
                              term={!!term && !!isSD}
                              onOpen={(o, el) => {
                                trigger.current = el
                                setOpenCell(o)
                              }}
                            />
                          ))}
                          {profileCols.map((c, i) => (
                            <td key={c.key} className={`px-2 py-1.5 text-center ${i === 0 ? 'border-l border-line' : ''}`}>
                              <ProfileValue profile={s.profile} col={c} min={profileMin} />
                            </td>
                          ))}
                          {isSD && <td className="border-l border-line px-2 py-1.5 text-center tabular-nums">{lowCount}</td>}
                          <td className="px-2 py-1.5 text-right">
                            <button
                              onClick={() => setOpenStudent(s.id)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-navy-700 hover:bg-navy-50 focus-visible:outline-2 focus-visible:outline-navy-700"
                            >
                              <History className="h-3 w-3" aria-hidden /> Riwayat
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {isSD && <TierGuides guides={list.tier_guides} />}
        </div>
      )}

      {panelStudent && panelCol && list && (
        <CellPanel
          key={`${panelStudent.id}:${panelCol.name}`}
          student={panelStudent}
          col={panelCol}
          limit={limit}
          gkLevel={list.reference.gk_level}
          refRubric={refRubric}
          levelLabel={levelLabel}
          finalLabel={finalLabel}
          term={!!term && !!isSD}
          onClose={close}
        />
      )}
      {openStudent != null && <StudentHistory key={openStudent} id={openStudent} onClose={() => setOpenStudent(null)} />}
    </div>
  )
}
