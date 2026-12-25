import { Fragment, useEffect, useRef } from 'react'
import type { ProgressColumn, ProgressStudent, StatusCell } from '../lib/api'
import { StatusBadge, SupportTierBadge } from './Recommendation'
import { StatusSelect } from './StatusEntry'
import { statusLabel } from '../lib/labels'

export type ProgressGroup = { key: string; label: string; students: ProgressStudent[] }

const aspectLabel: Record<ProgressColumn['aspect'], string> = {
  akademik: 'Akademik',
  diniyyah: 'Diniyyah',
  sea: 'Social-Emotional-Adab',
}

// Header singkat; nama lengkap tetap ada di title dan untuk pembaca layar.
const shortScope: Record<string, string> = {
  'PE/Physical Development': 'PE',
  'Bahasa Indonesia': 'B. Indonesia',
  'Responsible Decision-making': 'Decision-making',
}

// Tabel ala lembar "Student Monitoring Dashboard": satu baris per murid, header aspek lalu mapel/dimensi.
export function ProgressTable({
  columns,
  groups,
  highlight,
  overallNote,
  onOpen,
  entry,
}: {
  columns: ProgressColumn[]
  groups: ProgressGroup[]
  // "aspek|mapel" yang disorot; kosong berarti semua kolom sama.
  highlight: string
  // Keterangan untuk Overall yang kosong (mis. bulan belum dibekukan).
  overallNote: string
  onOpen: (id: number) => void
  // Mode Isi status: kolom ("aspek|mapel") yang boleh diubah menjadi dropdown.
  // startAspect: aspek yang digeser ke tampilan saat mode dibuka (kosong = kolom pertama yang bisa diisi).
  entry: { periodKey: string; keys: string[]; startAspect: string; onAnnounce: (msg: string, kind?: 'status' | 'alert') => void } | null
}) {
  const flat = columns.flatMap((c) => c.scopes.map((scope, i) => ({ aspect: c.aspect, scope, key: `${c.aspect}|${scope}`, first: i === 0 })))
  const width = flat.length + 4
  const tone = (key: string) => (!highlight ? '' : key === highlight ? 'bg-navy-50' : 'opacity-40')

  // Saat mode Isi status dibuka, geser tabel supaya kolom pertama yang bisa diisi terlihat di samping kolom Murid yang tetap.
  const scroller = useRef<HTMLDivElement>(null)
  const murid = useRef<HTMLTableCellElement>(null)
  const entryHead = useRef<HTMLTableCellElement>(null)
  const firstEntry = entry ? flat.find((c) => entry.keys.includes(c.key) && (!entry.startAspect || c.aspect === entry.startAspect))?.key : undefined
  useEffect(() => {
    if (!firstEntry || !scroller.current || !entryHead.current || !murid.current) return
    scroller.current.scrollLeft = entryHead.current.offsetLeft - murid.current.offsetWidth
  }, [firstEntry])

  const editedMark = (cell: StatusCell) => (
    <span title={cell.system ? `Dikoreksi guru · status otomatis: ${statusLabel[cell.system]}` : 'Diisi guru'}>
      <span aria-hidden className="block h-1.5 w-1.5 rounded-full bg-navy-700" />
      <span className="sr-only">koreksi</span>
    </span>
  )

  const renderCell = (s: ProgressStudent, col: (typeof flat)[number], cell: StatusCell | undefined) => {
    if (!cell) {
      return (
        <span className="text-muted">
          <span aria-hidden>–</span>
          <span className="sr-only">Tidak tersedia</span>
        </span>
      )
    }
    if (entry?.keys.includes(col.key)) {
      return (
        <span className="inline-flex items-center gap-1">
          <StatusSelect studentId={s.id} studentName={s.name} periodKey={entry.periodKey} cell={cell} onAnnounce={entry.onAnnounce} />
          {cell.edited && editedMark(cell)}
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1">
        {cell.status === '' ? (
          col.aspect === 'sea' ? (
            <span className="text-xs text-muted" title="Dinilai manual oleh guru">
              {/* Mode Isi status: kolom SEA yang terkunci bagi aktor ini adalah tugas wali kelas. */}
              {entry ? 'Diisi wali kelas' : 'Belum diisi'}
            </span>
          ) : (
            <span className="text-muted" title="Belum ada data">
              <span aria-hidden>–</span>
              <span className="sr-only">Belum ada data</span>
            </span>
          )
        ) : (
          <StatusBadge level={cell.status} />
        )}
        {cell.edited && editedMark(cell)}
      </span>
    )
  }

  return (
    // relative: offsetLeft header dihitung dari tabel di dalam wadah gulir ini.
    <div ref={scroller} className="relative overflow-x-auto">
      <table className="w-full border-collapse whitespace-nowrap text-sm">
        <thead className="text-left text-xs text-muted">
          <tr className="border-b border-line uppercase tracking-wide">
            <th ref={murid} scope="col" rowSpan={2} className="sticky left-0 z-10 bg-white px-4 py-2 align-bottom">
              Murid
            </th>
            <th scope="col" rowSpan={2} className="px-2 py-2 align-bottom">
              Kelas
            </th>
            {columns.map((c) => (
              <th key={c.aspect} scope="colgroup" colSpan={c.scopes.length} className="border-l border-line px-2 py-1.5 text-center">
                {aspectLabel[c.aspect]}
              </th>
            ))}
            <th scope="col" rowSpan={2} className="border-l border-line px-2 py-2 align-bottom">
              Overall
            </th>
            <th scope="col" rowSpan={2} className="border-l border-line px-2 py-2 align-bottom">
              Support Tier
            </th>
          </tr>
          <tr className="border-b border-line">
            {flat.map((col) => (
              <th key={col.key} ref={col.key === firstEntry ? entryHead : undefined} scope="col" title={col.scope} className={`px-2 py-1.5 font-semibold ${col.first ? 'border-l border-line' : ''} ${tone(col.key)}`}>
                {shortScope[col.scope] ? (
                  <>
                    <span aria-hidden>{shortScope[col.scope]}</span>
                    <span className="sr-only">{col.scope}</span>
                  </>
                ) : (
                  col.scope
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <Fragment key={g.key}>
              {g.label && (
                <tr className="border-b border-line bg-paper">
                  <th colSpan={width} scope="colgroup" className="py-1.5 text-left text-xs font-extrabold text-navy-900">
                    <span className="sticky left-0 px-4">
                      {g.label} <span className="font-normal text-muted">({g.students.length} murid)</span>
                    </span>
                  </th>
                </tr>
              )}
              {g.students.map((s) => (
                <tr key={s.id} className="border-b border-line last:border-b-0">
                  <th scope="row" className="sticky left-0 z-10 bg-white px-4 py-2 text-left font-semibold">
                    <button onClick={() => onOpen(s.id)} title="Lihat detail murid" className="text-left text-navy-700 hover:underline focus-visible:outline-2 focus-visible:outline-navy-700">
                      {s.name}
                    </button>
                  </th>
                  <td className="px-2 py-2 text-muted">{s.class}</td>
                  {flat.map((col) => (
                    <td key={col.key} className={`px-2 py-2 ${col.first ? 'border-l border-line' : ''} ${tone(col.key)}`}>
                      {renderCell(s, col, s.cells.find((c) => c.aspect === col.aspect && c.scope === col.scope))}
                    </td>
                  ))}
                  <td className="border-l border-line px-2 py-2">
                    {s.overall ? (
                      <StatusBadge level={s.overall} />
                    ) : (
                      <span className="text-muted" title={overallNote}>
                        <span aria-hidden>–</span>
                        <span className="sr-only">{overallNote}</span>
                      </span>
                    )}
                  </td>
                  <td className="border-l border-line px-2 py-2">
                    {s.support_tier ? (
                      <SupportTierBadge tier={s.support_tier} compact />
                    ) : s.needs_support && s.cells.some((c) => c.status === 'needs_attention') ? (
                      <button
                        onClick={() => onOpen(s.id)}
                        className="rounded bg-warn-bg px-1.5 py-0.5 text-xs font-semibold text-warn hover:underline focus-visible:outline-2 focus-visible:outline-navy-700"
                      >
                        Belum diisi<span className="sr-only">: Support Tier {s.name}</span>
                      </button>
                    ) : (
                      <span className="text-muted" title="Hanya untuk murid dengan Overall Needs Attention">
                        <span aria-hidden>–</span>
                        <span className="sr-only">Tidak perlu Support Tier</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}
