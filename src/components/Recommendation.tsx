import { useEffect, useState } from 'react'
import { ClipboardList } from 'lucide-react'
import type { Recommendation as Rec, StudentListItem, Tier, TierGuides as Guides } from '../lib/api'
import { groupLabel, studentGroup, tierGuideId, tierMeta } from '../lib/labels'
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

// Badge usulan tier. Menaut ke panduan tier itu di halaman yang sama dan membukanya (panduan Tier 2+ untuk tier 2).
// compact: hanya "Tier n" (untuk tabel lebar); artinya tetap terbaca lewat title dan pembaca layar.
export function TierBadge({ tier, compact = false }: { tier: Tier; compact?: boolean }) {
  if (tier === 0) return null
  const m = tierMeta[tier]
  const id = tierGuideId(tier)
  const open = () => {
    const el = document.getElementById(id)
    if (el instanceof HTMLDetailsElement) el.open = true
  }
  return (
    <a
      href={`#${id}`}
      onClick={open}
      title={`${m.meaning}. Buka panduan ${m.label}`}
      className="whitespace-nowrap rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700"
    >
      <Badge tone={m.tone}>
        {compact ? (
          <>
            {m.label}
            <span className="sr-only"> · {m.meaning}. Buka panduan</span>
          </>
        ) : (
          <>
            {m.label} · {m.meaning}
          </>
        )}
      </Badge>
    </a>
  )
}

// Kelompok satu murid di Daftar murid dan Rekap nilai: badge tier (menaut ke panduan) atau status tanpa tier.
export function GroupBadge({ s, isSD, compact }: { s: StudentListItem; isSD: boolean; compact?: boolean }) {
  const g = studentGroup(s)
  if (g === 'tier1' || g === 'tier2') return <TierBadge tier={s.tier} compact={compact} />
  return (
    <span className="whitespace-nowrap">
      <Badge tone={g === 'ok' ? 'ok' : g === 'behind' ? 'warn' : 'neutral'}>{groupLabel(g, isSD)}</Badge>
    </span>
  )
}

// Panduan per tier, bisa dibuka satu per satu. Dipakai di daftar murid, rekap nilai, dan temuan kolom Murid.
// Panduan yang cocok dengan alamat halaman (#panduan-tier-2) terbuka saat halaman dimuat atau alamatnya berubah.
// Tier 3 tidak pernah diusulkan dari data: panduannya hanya acuan bagi wali kelas.
export function TierGuides({ guides, intro }: { guides: Guides | null | undefined; intro?: string }) {
  const [open, setOpen] = useState<Record<string, boolean>>({})
  useEffect(() => {
    const sync = () => {
      const h = window.location.hash.slice(1)
      if (/^panduan-tier-[123]$/.test(h)) setOpen((o) => ({ ...o, [h]: true }))
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])

  if (!guides) return null
  const items = ([1, 2, 3] as const).flatMap((t) => {
    const rec = guides[`${t}` as const]
    return rec ? [{ t, rec }] : []
  })
  if (items.length === 0) return null
  const draftRec = items.find((i) => i.rec.status === 'draft')?.rec
  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="inline-flex items-center gap-2 text-base font-extrabold text-navy-900">
          <ClipboardList className="h-4 w-4" aria-hidden /> Tindak lanjut per tier
        </h2>
        {draftRec && <Badge tone="warn">Draf</Badge>}
      </div>
      {intro && <p className="mb-2 text-sm text-muted">{intro}</p>}
      <div className="flex flex-col gap-2">
        {items.map(({ t, rec }) => {
          const id = tierGuideId(t)
          return (
            <details
              key={t}
              id={id}
              open={open[id] || undefined}
              onToggle={(e) => {
                const isOpen = e.currentTarget.open
                setOpen((o) => (o[id] === isOpen ? o : { ...o, [id]: isOpen }))
              }}
              className="scroll-mt-4 rounded-lg border border-line px-3 py-2"
            >
              <summary className="cursor-pointer font-bold text-navy-900 focus-visible:outline-2 focus-visible:outline-navy-700">
                {tierMeta[t].label}: {rec.summary} {rec.status === 'draft' && <Badge tone="warn">Draf</Badge>}
              </summary>
              <div className="mt-2 flex flex-col gap-2">
                {t === 3 && (
                  <p role="note" className="text-xs text-muted">
                    <strong>Ditetapkan wali kelas, bukan dari data.</strong> Dashboard tidak pernah mengusulkan Tier 3; panduan ini hanya acuan.
                  </p>
                )}
                <Body rec={rec} />
              </div>
            </details>
          )
        })}
      </div>
      {draftRec && (
        <div className="mt-3">
          <DraftNote rec={draftRec} />
        </div>
      )}
    </Card>
  )
}
