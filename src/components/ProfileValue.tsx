import type { ProfileMin, StudentProfile } from '../lib/api'
import { ratioView, type ProfileColumn } from '../lib/labels'

// Satu nilai profil belajar: persen bila datanya cukup, selain itu "n/d" dengan pembilang/penyebut.
export function ProfileValue({ profile, col, min }: { profile?: StudentProfile; col: ProfileColumn; min: ProfileMin }) {
  if (!profile) return <span className="text-muted">–</span>
  const v = ratioView(profile[col.key], min[col.min])
  return (
    <span className="tabular-nums" title={v.detail ? `${v.detail} (${col.unit})` : undefined}>
      {v.text}
      {v.text === 'n/d' && v.detail && <span className="block text-[11px] text-muted">{v.detail}</span>}
    </span>
  )
}
