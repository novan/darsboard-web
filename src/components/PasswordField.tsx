import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { inputClass } from './ui'

export const MIN_PASSWORD = 12

// Isian kata sandi dengan tombol tampilkan. Isian baru menyebut syarat panjangnya.
export function PasswordField({ label, name, autoComplete }: { label: string; name: string; autoComplete: 'current-password' | 'new-password' }) {
  const [shown, setShown] = useState(false)
  const isNew = autoComplete === 'new-password'
  return (
    <div className="flex flex-col gap-1 text-sm font-semibold">
      <label htmlFor={`pw-${name}`}>{label}</label>
      <span className="flex gap-2">
        <input
          id={`pw-${name}`}
          className={inputClass}
          type={shown ? 'text' : 'password'}
          name={name}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={isNew ? `pw-${name}-hint` : undefined}
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-pressed={shown}
          aria-label={`Tampilkan ${label.toLowerCase()}`}
          className="rounded-lg border border-line px-3 text-navy-700 hover:bg-navy-50 focus-visible:outline-2 focus-visible:outline-navy-700"
        >
          {shown ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        </button>
      </span>
      {isNew && (
        <span id={`pw-${name}-hint`} className="text-xs font-normal text-muted">
          Minimal {MIN_PASSWORD} karakter.
        </span>
      )}
    </div>
  )
}
