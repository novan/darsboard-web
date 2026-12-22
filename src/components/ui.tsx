import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { tones, type Tone } from '../lib/tones'

export function Spinner({ label = 'Memuat…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 p-6 text-muted">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {label}
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-white p-4 shadow-sm ${className}`}>{children}</section>
}


export const inputClass =
  'w-full rounded-lg border border-line bg-white px-3 py-2 text-sm font-normal text-ink focus-visible:outline-2 focus-visible:outline-navy-700'

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger">
      {children}
    </p>
  )
}

// Dialog modal bawaan browser: fokus terkurung di dalamnya, Esc menutup (kecuali saat busy), dan fokus kembali ke tombol pembuka.
// useLayoutEffect: close() harus jalan sebelum elemen dilepas supaya browser bisa mengembalikan fokus.
export function Dialog({ title, busy = false, onClose, children }: { title: string; busy?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const d = ref.current
    d?.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      onKeyDown={(e) => {
        // Chrome menutup paksa pada Esc kedua meski cancel dicegah.
        if (busy && e.key === 'Escape') e.preventDefault()
      }}
      className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-white p-4 text-ink shadow-xl backdrop:bg-black/30"
    >
      <h3 id={titleId} className="mb-3 text-base font-extrabold text-navy-900">
        {title}
      </h3>
      {children}
    </dialog>
  )
}

// Lencana selalu memuat teks; warna hanya penegas.
export function Badge({ children, tone = 'neutral', icon }: { children: ReactNode; tone?: Tone; icon?: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>
      {icon}
      {children}
    </span>
  )
}

export function Button({
  children,
  variant = 'primary',
  ...rest
}: { variant?: 'primary' | 'ghost' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700 disabled:opacity-60'
  const style =
    variant === 'primary' ? 'bg-navy-900 text-white hover:bg-navy-700' : 'text-navy-700 hover:bg-navy-50 border border-line'
  return (
    <button className={`${base} ${style}`} {...rest}>
      {children}
    </button>
  )
}
