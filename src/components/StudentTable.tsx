import { History } from 'lucide-react'
import type { ProfileMin, StudentProfile, Tier } from '../lib/api'
import { profileColumnsFor } from '../lib/labels'
import { ProfileValue } from './ProfileValue'
import { TierBadge } from './Recommendation'
import { Badge } from './ui'

export type StudentRow = {
  id: number
  name: string
  className: string
  detail: string
  behind: boolean
  tier?: Tier
  profile?: StudentProfile
}

// Tabel murid pada temuan. Profil belajar (bila ada) tampil sebagai kolom terpisah di layar lebar dan sebagai baris
// kedua di bawah nama di layar sempit. "Tugas sudah dinilai" dan Adab hanya untuk SD.
export function StudentTable({
  rows,
  onOpen,
  profileMin,
  isSD = true,
}: {
  rows: StudentRow[]
  onOpen: (id: number) => void
  profileMin?: ProfileMin
  isSD?: boolean
}) {
  if (rows.length === 0) return <p className="text-sm text-muted">Tidak ada murid yang ditampilkan untuk temuan ini.</p>
  const showProfile = !!profileMin && rows.some((r) => r.profile)
  const cols = profileColumnsFor(isSD)
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <th className="py-2 pr-3">Murid</th>
            <th className="py-2 pr-3">Kelas</th>
            <th className="py-2 pr-3">Keterangan</th>
            {showProfile &&
              cols.map((c) => (
                <th key={c.key} scope="col" className="hidden px-2 py-2 text-center md:table-cell">
                  {c.label}
                  <span className="block text-[10px] font-normal normal-case tracking-normal">{c.unit}</span>
                </th>
              ))}
            <th className="py-2">
              <span className="sr-only">Riwayat</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.id}-${r.className}`} className="border-b border-line align-top">
              <th scope="row" className="py-2 pr-3 text-left font-semibold">
                {r.name}
                {showProfile && profileMin && (
                  <span className="mt-1 block text-xs font-normal text-muted md:hidden">
                    {cols.map((c, i) => (
                      <span key={c.key}>
                        {i > 0 && ' · '}
                        {c.label}: <ProfileValue profile={r.profile} col={c} min={profileMin} />
                      </span>
                    ))}
                  </span>
                )}
              </th>
              <td className="py-2 pr-3">{r.className}</td>
              <td className="py-2 pr-3">
                {r.behind ? <Badge tone="warn">Tertinggal</Badge> : <Badge tone="ok">Di level acuan</Badge>} {r.tier ? <TierBadge tier={r.tier} /> : null}{' '}
                <span className="text-muted">{r.detail}</span>
              </td>
              {showProfile &&
                profileMin &&
                cols.map((c) => (
                  <td key={c.key} className="hidden px-2 py-2 text-center md:table-cell">
                    <ProfileValue profile={r.profile} col={c} min={profileMin} />
                  </td>
                ))}
              <td className="py-2 text-right">
                <button
                  onClick={() => onOpen(r.id)}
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
  )
}
