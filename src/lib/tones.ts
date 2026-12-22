// Kelas warna per nada, dipakai Badge dan kontrol status.
export type Tone = 'neutral' | 'ok' | 'warn' | 'danger' | 'info'
export const tones: Record<Tone, string> = {
  neutral: 'bg-paper text-muted border-line',
  ok: 'bg-ok-bg text-ok border-ok/30',
  warn: 'bg-warn-bg text-warn border-warn/30',
  danger: 'bg-danger-bg text-danger border-danger/30',
  info: 'bg-navy-50 text-navy-700 border-navy-700/20',
}
