import type { Unit } from '../lib/api'

// Pilihan unit; dipakai Agenda, Progress Status, dan Laporan. Akun satu unit (koordinator) cukup melihat nama unitnya.
export function UnitToggle({ unit, units, onChange }: { unit: Unit; units: Unit[]; onChange: (u: Unit) => void }) {
  if (units.length < 2) return <span className="py-2 text-sm font-bold text-navy-900">Unit {unit}</span>
  return (
    <div role="group" aria-label="Unit" className="inline-flex overflow-hidden rounded-lg border border-line bg-white">
      {units.map((u) => (
        <button
          key={u}
          type="button"
          onClick={() => onChange(u)}
          aria-pressed={unit === u}
          className={`px-4 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-navy-700 ${
            unit === u ? 'bg-navy-900 text-white' : 'text-navy-700 hover:bg-navy-50'
          }`}
        >
          {u}
        </button>
      ))}
    </div>
  )
}
