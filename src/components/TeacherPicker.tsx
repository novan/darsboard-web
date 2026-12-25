import { useState } from 'react'
import type { TeacherItem, Unit } from '../lib/api'
import { normName } from '../lib/labels'
import { Badge, inputClass } from './ui'

const sourceLabel = { skolu: 'Skolu', gk: 'Guru Kreator' }

function classText(c: TeacherItem['classes'][number]) {
  return `${c.name} (${c.subjects.join(', ')})`
}

const homerooms = (t: TeacherItem) => t.classes.filter((c) => c.homeroom)

// Teks yang dicari: nama, dan untuk wali kelas juga "wali kelas <nama kelas>".
const searchText = (t: TeacherItem) => [t.name, ...homerooms(t).map((c) => `wali kelas ${c.name}`)].map(normName).join('|')

// Pemilih data guru untuk satu akun. Boleh lebih dari satu: guru yang sama bisa tercatat terpisah di Skolu dan GK.
export function TeacherPicker({
  teachers,
  selected,
  onChange,
  userId,
  unit,
  ownerEmail,
}: {
  teachers: TeacherItem[]
  selected: number[]
  onChange: (ids: number[]) => void
  // Akun yang sedang diubah; undefined untuk akun baru.
  userId?: number
  // Unit koordinator; kelas di luar unit ini tidak masuk cakupannya.
  unit?: Unit | ''
  ownerEmail: (userId: number) => string
}) {
  const [query, setQuery] = useState('')
  // Guru yang sudah terpilih saat dibuka tampil di atas; urutannya tidak berubah saat mencentang.
  const [first] = useState(selected)
  const q = normName(query.trim())
  const shown = teachers
    .filter((t) => !q || searchText(t).includes(q) || String(t.id) === q)
    .sort((a, b) => Number(first.includes(b.id)) - Number(first.includes(a.id)))
  const toggle = (id: number) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])

  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold">Data guru yang dipetakan ({selected.length} dipilih)</legend>
      <p className="text-xs text-muted">Pilih semua data milik orang yang sama. Satu guru bisa tercatat terpisah di Skolu dan Guru Kreator.</p>
      <input
        type="search"
        aria-label="Cari guru"
        placeholder="Cari nama, ID, atau “wali kelas”"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        className={inputClass}
      />
      <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line">
        {shown.length === 0 && <li className="px-3 py-3 text-sm text-muted">{teachers.length === 0 ? 'Belum ada data guru dari sinkronisasi.' : 'Tidak ada guru yang cocok.'}</li>}
        {shown.map((t) => {
          const taken = t.user_id != null && t.user_id !== userId
          const taught = t.classes.filter((c) => c.subjects.length > 0)
          const outside = unit ? t.classes.filter((c) => c.unit !== unit) : []
          return (
            <li key={t.id}>
              <label className={`flex items-start gap-2 px-3 py-2 text-sm ${taken ? 'opacity-60' : 'cursor-pointer hover:bg-navy-50'}`}>
                <input type="checkbox" className="mt-1" checked={selected.includes(t.id)} disabled={taken} onChange={() => toggle(t.id)} />
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{t.name}</span> <span className="text-xs text-muted">ID {t.id}</span>{' '}
                  {t.sources.map((s) => (
                    <span key={s} className="mr-1">
                      <Badge>{sourceLabel[s]}</Badge>
                    </span>
                  ))}
                  {homerooms(t).map((c) => (
                    <span key={c.name} className="mr-1">
                      <Badge tone="ok">Wali kelas {c.name}</Badge>
                    </span>
                  ))}
                  {taught.length > 0 && <span className="block text-xs text-muted">{taught.map(classText).join(' · ')}</span>}
                  {t.classes.length === 0 && <span className="block text-xs text-muted">Belum ada kelas</span>}
                  {taken && <span className="block text-xs font-semibold text-warn">Sudah dipetakan ke {ownerEmail(t.user_id!)}</span>}
                  {outside.length > 0 && (
                    <span className="block text-xs font-semibold text-warn">Di luar unit {unit}, tidak masuk cakupan: {outside.map((c) => c.name).join(', ')}</span>
                  )}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}
