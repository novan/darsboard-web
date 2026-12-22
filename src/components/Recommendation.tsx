import { useState } from 'react'
import { ClipboardList } from 'lucide-react'
import type { Recommendation as Rec, StatusLevel, StatusLevelDef, SupportTier } from '../lib/api'
import { supportTierMeta } from '../lib/api'
import { statusTone, statusLabelOf } from '../lib/labels'
import { Badge, Card } from './ui'

// Penanda bahwa isi rekomendasi belum disahkan dari SOP sekolah.
function DraftNote({ rec }: { rec: Rec }) {
  if (rec.status !== 'draft') return null
  return (
    <p role="note" className="rounded-lg border border-warn/30 bg-warn-bg px-3 py-2 text-xs text-warn">
      <strong>Draf, belum dari SOP.</strong> Rekomendasi ini disusun dari arahan rapat dan akan diganti setelah SOP Ms Mufi selesai. Pakai sebagai
      bahan diskusi, bukan instruksi.
    </p>
  )
}

function Body({ rec }: { rec: Rec }) {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p>
        <span className="font-semibold text-muted">Dipimpin oleh:</span> {rec.owner}
      </p>
      <ol className="list-decimal pl-5">
        {rec.steps.map((s, i) => (
          <li key={i} className="py-0.5">
            {s}
          </li>
        ))}
      </ol>
      {rec.monitor && (
        <p>
          <span className="font-semibold text-muted">Yang dipantau sesudahnya:</span> {rec.monitor}
        </p>
      )}
    </div>
  )
}

// Rekomendasi tindak lanjut untuk satu temuan.
export function RecommendationCard({ rec }: { rec: Rec }) {
  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-navy-900">
          <ClipboardList className="h-4 w-4" aria-hidden /> Rekomendasi tindak lanjut
        </h2>
        {rec.status === 'draft' && <Badge tone="warn">Draf</Badge>}
      </div>
      <p className="mb-2 font-semibold">{rec.summary}</p>
      <Body rec={rec} />
      <div className="mt-3">
        <DraftNote rec={rec} />
      </div>
    </Card>
  )
}

// Lencana satu level Progress Status: selalu teks + warna (bukan warna saja).
export function StatusBadge({ level, className = '' }: { level: StatusLevel; className?: string }) {
  if (level === '') {
    return <Badge tone="neutral">Belum ada data</Badge>
  }
  return (
    <span className={className}>
      <Badge tone={statusTone[level]}>{statusLabelOf(level)}</Badge>
    </span>
  )
}

// Lencana Support Tier (R12): Tier 1 Universal, Tier 2 Targeted, Tier 3 Intensive.
export function SupportTierBadge({ tier, compact = false }: { tier: SupportTier; compact?: boolean }) {
  const m = supportTierMeta[tier]
  return (
    <Badge tone={m.tone}>
      {compact ? m.label : `${m.label} · ${m.name}`}
    </Badge>
  )
}

// Penanda overall: level + badge penghitung Needs Attention (R8, KD3).
export function OverallBadge({ level, needs }: { level: StatusLevel; needs: number }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <StatusBadge level={level} />
      {needs > 0 && level !== 'needs_attention' && <Badge tone="danger">{needs} Needs Attention</Badge>}
    </span>
  )
}

// Penjelasan definisi keempat level (R3) dari config/indicators.yaml. Dipakai panel "Cara membaca level".
export function LevelDefinitions({ levels }: { levels: StatusLevelDef[] }) {
  const [open, setOpen] = useState(false)
  if (!levels || levels.length === 0) return null
  return (
    <details id="cara-membaca-level" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)} className="rounded-xl border border-line bg-white p-4">
      <summary className="cursor-pointer text-sm font-extrabold text-navy-900">Cara membaca level Progress Status</summary>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
        {levels.map((l) => (
          <div key={l.id} className="rounded-lg border border-line bg-paper p-3">
            <dt className="flex items-center gap-2 text-sm font-bold text-navy-900">
              <Badge tone={statusTone[l.id as Exclude<StatusLevel, ''>] ?? 'neutral'}>{l.label}</Badge>
            </dt>
            <dd className="mt-1 text-xs text-muted">{l.definition}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
