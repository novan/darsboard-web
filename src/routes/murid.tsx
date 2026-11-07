import { useMemo, useState } from 'react'
import { useLoaderData, useNavigation, type LoaderFunctionArgs } from 'react-router'
import { History, Search } from 'lucide-react'
import { studentListLoader } from '../lib/studentList.server'
import { useAutoRefresh } from '../lib/useAutoRefresh'
import { groupLabel, groupsFor, normName, studentGroup, tierRule, type StudentGroup } from '../lib/labels'
import { GroupBadge, TierGuides } from '../components/Recommendation'
import { Select } from '../components/Select'
import { StudentHistory } from '../components/StudentHistory'
import { UnitPeriodBar } from '../components/UnitPeriodBar'

export const loader = (args: LoaderFunctionArgs) => studentListLoader(args)

type Filter = 'all' | StudentGroup

export default function Murid() {
  const data = useLoaderData<typeof loader>()
  const loading = useNavigation().state === 'loading'
  useAutoRefresh()
  const [filter, setFilter] = useState<Filter>('all')
  const [className, setClassName] = useState('')
  const [query, setQuery] = useState('')
  const [openStudent, setOpenStudent] = useState<number | null>(null)

  const list = data.periods ? data.list : null
  const isSD = list?.unit === 'SD'
  const groups = groupsFor(!!isSD)
  const activeFilter: Filter = filter !== 'all' && !groups.includes(filter) ? 'all' : filter
  const shown = useMemo(() => {
    if (!list) return []
    const q = normName(query.trim())
    return list.students.filter(
      (s) => (activeFilter === 'all' || studentGroup(s) === activeFilter) && (!className || s.class === className) && (!q || normName(s.name).includes(q)),
    )
  }, [list, activeFilter, className, query])

  if (!data.periods) {
    return (
      <p role="alert" className="rounded-lg border border-line bg-white p-4">
        {data.error.code === 'no_run'
          ? 'Belum ada hasil perhitungan. Jalankan sinkronisasi data terlebih dahulu, lalu muat ulang halaman ini.'
          : data.error.message}
      </p>
    )
  }

  const countOf = (g: StudentGroup) => (list ? list.students.filter((s) => studentGroup(s) === g).length : 0)
  const cards: { key: Filter; label: string; n: number }[] = list
    ? [{ key: 'all', label: 'Semua murid', n: list.counts.total }, ...groups.map((g) => ({ key: g, label: groupLabel(g, !!isSD), n: countOf(g) }))]
    : []
  const rule = tierRule(list?.reference.tier2_min_scopes ?? 2)
  const classOptions = list ? [{ value: '', label: 'Semua kelas' }, ...list.classes.map((c) => ({ value: c, label: c }))] : []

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
          <section aria-labelledby="ringkasan-murid">
            <h2 id="ringkasan-murid" className="mb-2 text-base font-extrabold text-navy-900">
              Murid {list.unit} <span className="font-semibold text-muted">· {list.counts.total} murid pada {list.period.label}</span>
            </h2>
            <div className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${isSD ? 'md:grid-cols-6' : 'md:grid-cols-4'}`}>
              {cards.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  aria-pressed={activeFilter === c.key}
                  onClick={() => setFilter(c.key)}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700 ${
                    activeFilter === c.key ? 'border-navy-700 bg-navy-50' : 'border-line bg-white hover:border-navy-700'
                  }`}
                >
                  <span className="text-sm font-bold text-navy-900">{c.label}</span>
                  <span className="text-2xl font-extrabold tabular-nums">{c.n}</span>
                </button>
              ))}
            </div>
            {isSD ? (
              <p className="mt-2 text-xs text-muted">
                Tier adalah <strong>usulan dari data</strong>, dihitung hanya dari mapel akademik (Guru Kreator) tempat murid di bawah level acuan:{' '}
                <strong>Tier 1</strong> {rule.tier1} (bisa diselesaikan murid), <strong>Tier 2+</strong> {rule.tier2} (butuh pendampingan guru).{' '}
                <strong>Tier 3</strong> tidak pernah dihitung dari data: wali kelas dan Ms Mufi yang menetapkannya. Wali kelas dan Ms Mufi juga menetapkan
                tier akhir; definisi final masih disusun. <strong>Tertinggal (tanpa tier)</strong>: murid tertinggal hanya di area rubrik Skolu
                (termasuk Adab), jadi tidak diberi tier. <strong>Belum cukup data</strong>: murid belum punya cukup penilaian pada periode ini.
              </p>
            ) : (
              <p className="mt-2 text-xs text-muted">
                Murid TK tidak diberi tier. <strong>Tertinggal</strong>: di bawah level acuan pada beberapa area rubrik.{' '}
                <strong>Belum cukup data</strong>: murid belum punya cukup penilaian pada periode ini.
              </p>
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
          </div>

          <section className="overflow-hidden rounded-xl border border-line bg-white" aria-label="Daftar murid">
            <p className="border-b border-line bg-paper px-4 py-2 text-sm text-muted" role="status">
              Menampilkan {shown.length} dari {list.counts.total} murid
            </p>
            {shown.length === 0 ? (
              <p className="px-4 py-6 text-sm text-muted">Tidak ada murid yang cocok dengan pilihan ini.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                      <th className="px-4 py-2">Murid</th>
                      <th className="px-2 py-2">Kelas</th>
                      <th className="px-2 py-2">{isSD ? 'Usulan tier' : 'Status'}</th>
                      <th className="px-2 py-2">Tertinggal di</th>
                      <th className="px-4 py-2">
                        <span className="sr-only">Riwayat</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((s) => (
                      <tr key={s.id} className="border-b border-line last:border-b-0">
                        <th scope="row" className="px-4 py-2 text-left font-semibold">
                          {s.name}
                        </th>
                        <td className="whitespace-nowrap px-2 py-2">{s.class}</td>
                        <td className="px-2 py-2">
                          <GroupBadge s={s} isSD={!!isSD} />
                        </td>
                        <td className="px-2 py-2 text-muted">
                          {s.behind > 0
                            ? isSD && s.tier > 0
                              ? `${s.behind_scopes.join(', ')} · tertinggal ${s.tier_behind} dari ${s.tier_assessed} mapel akademik`
                              : isSD
                                ? `${s.behind_scopes.join(', ')} · bukan mapel akademik, jadi tanpa tier`
                                : `${s.behind_scopes.join(', ')} (${s.behind} dari ${s.assessed} area)`
                            : s.status === 'ok'
                              ? `${s.assessed} ${isSD ? 'mapel/area' : 'area'} dinilai`
                              : '–'}
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button
                            onClick={() => setOpenStudent(s.id)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-navy-700 hover:bg-navy-50 focus-visible:outline-2 focus-visible:outline-navy-700"
                          >
                            <History className="h-3 w-3" aria-hidden /> Riwayat
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {list && isSD && <TierGuides guides={list.tier_guides} />}

      {openStudent != null && <StudentHistory key={openStudent} id={openStudent} onClose={() => setOpenStudent(null)} />}
    </div>
  )
}
