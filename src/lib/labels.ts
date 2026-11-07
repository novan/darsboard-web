import type { ClassCell, Component, ColumnKey, FinalGrade, FinalGradesInfo, ProfileMin, Ratio } from './api'

export const columnMeta: Record<ColumnKey, { title: string; hint: string; action: string }> = {
  program: {
    title: 'Program',
    hint: 'Semua kelas di jenjang itu tertinggal, jadi kemungkinan masalahnya ada di rancangan atau materi, bukan di satu guru.',
    action: 'Tinjau rancangan dan materi pelajaran.',
  },
  guru: {
    title: 'Guru',
    hint: 'Satu kelas tertinggal sementara kelas paralelnya baik.',
    action: 'Dampingi guru atau cek cara mengajar di kelas itu.',
  },
  murid: {
    title: 'Murid',
    hint: 'Murid yang tertinggal padahal kelasnya secara umum baik.',
    action: 'Beri pendampingan kepada murid yang bersangkutan.',
  },
  tinjau: {
    title: 'Perlu ditinjau',
    hint: 'Datanya belum cukup untuk memastikan penyebabnya.',
    action: 'Cek data, atau konfirmasi langsung dengan guru dan koordinator.',
  },
}

export const patternLabel: Record<string, string> = {
  program_semua_kelas: 'Semua kelas tertinggal',
  guru_satu_kelas: 'Satu kelas tertinggal',
  satu_guru_semua_kelas: 'Satu guru mengajar semua kelas',
  guru_tumpang_tindih: 'Guru mengajar lintas kelas',
  guru_tidak_diketahui: 'Guru belum diketahui',
  perbandingan_belum_setara: 'Standar penilaian belum sama',
  data_belum_cukup_dibandingkan: 'Data belum cukup dibandingkan',
  semua_kelas_proses_lemah: 'Proses mengajar lemah di semua kelas',
  satu_kelas_proses_lengkap: 'Proses lengkap, hasil rendah',
  proses_tidak_tersedia: 'Data proses belum tersedia',
  pola_satu_bulan: 'Baru terlihat satu bulan',
  satu_kelas_saja: 'Hanya satu kelas diamati',
  murid_tertinggal: 'Murid tertinggal',
}

export const signalLabel: Record<string, string> = {
  plan_on_time: 'Rencana pembelajaran tepat waktu',
  execution_coverage: 'Rencana yang terlaksana',
  grading_timeliness: 'Ketepatan penilaian',
  grade_completeness: 'Kelengkapan nilai',
  assessment_density: 'Penilaian rubrik per murid',
  lesson_coverage: 'Materi berbeda yang dilatih',
}

// Sinyal Skolu berupa hitungan (bukan rasio) dan dibandingkan antar kelas paralel.
const countSignals = new Set(['assessment_density', 'lesson_coverage'])
export const fmtSignal = (name: string, v: number) =>
  countSignals.has(name) ? new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(v) : `${Math.round(v * 100)}%`

export const processLabel: Record<ClassCell['process']['status'], string> = {
  ok: 'Lengkap',
  borderline: 'Perlu dicermati',
  weak: 'Lemah',
  unavailable: 'Tidak tersedia',
}

const reasonLabel: Record<string, string> = {
  insufficient_data: 'data belum cukup',
  not_applicable: 'tidak berlaku untuk jenjang ini',
  riwayat_belum_cukup: 'riwayat penilaian belum cukup',
  belum_ada_periode_pembanding: 'belum ada periode pembanding',
  periode_pembanding_tidak_cukup_data: 'data periode pembanding belum cukup',
}

export const reasonText = (r?: string) => (r ? (reasonLabel[r] ?? r) : '')

export const directionLabel: Record<Component['direction'], string> = {
  membaik: 'Meningkat',
  tetap: 'Tetap',
  memburuk: 'Menurun',
  tidak_tersedia: 'Arah belum tersedia',
}

export const sourceLabel: Record<string, string> = { skolu: 'Skolu', gurukreator: 'Guru Kreator' }

export const pulseTitle = { commitment: 'Komitmen', process: 'Proses', outcome: 'Hasil' } as const

export const pct = (v?: number) => (v == null ? '–' : `${Math.round(v * 100)}%`)

const dateFmt = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
const dateTimeFmt = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' })
export const fmtDate = (iso?: string) => (iso ? dateFmt.format(new Date(iso)) : '–')
export const fmtDateTime = (iso?: string) => (iso ? dateTimeFmt.format(new Date(iso)) : '–')

// Keterangan tambahan per komponen denyut. Proses lemah adalah ukuran terbalik: makin kecil makin baik.
export const componentHint: Record<string, string> = { weak_cells: 'Makin kecil makin baik.' }

// Selisih dua persentase dalam poin, dengan tanda. Contoh: +2 poin, −3 poin, 0 poin.
export function pointsDiff(cur?: number, prev?: number): string {
  if (cur == null || prev == null) return ''
  // Selisih dihitung dari angka yang tampil (dibulatkan) supaya cocok dengan persentase di layar.
  const d = Math.round(cur * 100) - Math.round(prev * 100)
  return `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)} poin`
}

// Selisih dua persentase dalam poin bulat (dari angka yang tampil, dibulatkan). 0 bila salah satunya kosong.
export function pointsDelta(cur?: number, prev?: number): number {
  if (cur == null || prev == null) return 0
  return Math.round(cur * 100) - Math.round(prev * 100)
}

// Tier murid (rapat 26 Okt 2026). Definisi final disusun Ms Mufi; dashboard hanya mengusulkan dari data.
// Tier 2 berarti "Tier 2+". Tier 3 tidak pernah dari data: hanya panduannya yang tampil, sebagai acuan wali kelas.
export type TierKey = 1 | 2 | 3
export const tierMeta: Record<TierKey, { label: string; meaning: string; tone: 'danger' | 'warn' | 'info' }> = {
  3: { label: 'Tier 3', meaning: 'Butuh kolaborasi pihak lain', tone: 'danger' },
  2: { label: 'Tier 2+', meaning: 'Butuh pendampingan guru', tone: 'warn' },
  1: { label: 'Tier 1', meaning: 'Bisa diselesaikan murid', tone: 'info' },
}

// Id panduan tier di halaman; badge tier menaut ke sini.
export const tierGuideId = (t: TierKey) => `panduan-tier-${t}`

// Penjelasan ambang tier dari run yang ditampilkan (reference.tier2_min_scopes), bukan angka tetap.
export function tierRule(tier2Min: number) {
  return {
    tier1: tier2Min <= 2 ? 'tertinggal di 1 mapel akademik' : `tertinggal di 1 sampai ${tier2Min - 1} mapel akademik`,
    tier2: `tertinggal di ${tier2Min} mapel akademik atau lebih`,
  }
}

// Kelompok murid yang dipakai kartu dan filter di Daftar murid dan Rekap nilai. "behind" = tertinggal tanpa tier
// (area rubrik atau Adab saja, atau murid TK); murid bertier selalu masuk tier1/tier2.
export type StudentGroup = 'tier2' | 'tier1' | 'behind' | 'ok' | 'insufficient'
export function studentGroup(s: { status: string; tier: number; behind: number }): StudentGroup {
  if (s.tier === 2) return 'tier2'
  if (s.tier === 1) return 'tier1'
  if (s.behind > 0) return 'behind'
  return s.status === 'insufficient' ? 'insufficient' : 'ok'
}
export const groupLabel = (g: StudentGroup, isSD: boolean) =>
  g === 'tier2'
    ? tierMeta[2].label
    : g === 'tier1'
      ? tierMeta[1].label
      : g === 'behind'
        ? isSD
          ? 'Tertinggal (tanpa tier)'
          : 'Tertinggal'
        : g === 'ok'
          ? 'Di level acuan'
          : 'Belum cukup data'
// Urutan tampil: yang butuh perhatian paling besar dulu.
export const groupRank: Record<StudentGroup, number> = { tier2: 4, tier1: 3, behind: 2, insufficient: 1, ok: 0 }

// Kelompok yang berlaku per unit. SD: Tier 2+, Tier 1, Tertinggal (tanpa tier), Di level acuan, Belum cukup data. TK: tanpa tier.
const groupsSD: readonly StudentGroup[] = ['tier2', 'tier1', 'behind', 'ok', 'insufficient']
const groupsTK: readonly StudentGroup[] = ['behind', 'ok', 'insufficient']
export const groupsFor = (isSD: boolean): readonly StudentGroup[] => (isSD ? groupsSD : groupsTK)
// Pilihan filter dari unit lain (mis. tier2 sesudah pindah dari SD ke TK) tidak berlaku: halaman tetap terpasang saat unit berubah,
// jadi tiap halaman menganggap pilihan yang tidak ada di groupsFor(unit) sebagai "semua".

// Pencarian nama: tanpa huruf besar dan tanpa tanda diakritik.
export const normName = (s: string) => s.toLocaleLowerCase('id').normalize('NFKD').replace(/\p{M}/gu, '')

// Kolom profil belajar. Satuan di header supaya persen terbaca tanpa tooltip. Ambang "n/d" per kolom: hari untuk kehadiran
// dan ketepatan datang, tugas untuk penyelesaian tugas, pelajaran untuk Adab. "Tugas sudah dinilai" dan Adab hanya untuk SD.
export type ProfileKey = 'attendance' | 'punctuality' | 'task_completion' | 'adab'
export type ProfileColumn = { key: ProfileKey; label: string; unit: string; min: keyof ProfileMin; sdOnly: boolean }
export const profileColumns: ProfileColumn[] = [
  { key: 'attendance', label: 'Kehadiran', unit: '% hari tercatat', min: 'days', sdOnly: false },
  { key: 'punctuality', label: 'Tepat waktu', unit: '% kedatangan', min: 'days', sdOnly: false },
  { key: 'task_completion', label: 'Tugas sudah dinilai', unit: '% tugas jatuh tempo', min: 'tasks', sdOnly: true },
  { key: 'adab', label: 'Adab', unit: '% pelajaran di level acuan', min: 'lessons', sdOnly: true },
]
export const profileColumnsFor = (isSD: boolean) => profileColumns.filter((c) => isSD || !c.sdOnly)
// Ambang bawaan bila backend belum mengirim reference.profile_min (sama dengan config/rules.yaml).
export const defaultProfileMin: ProfileMin = { days: 10, tasks: 5, lessons: 2 }

// Rasio profil belajar: persen bila penyebutnya cukup (>= ambang), selain itu "n/d" dengan pembilang/penyebut di detail.
export function ratioView(r: Ratio | undefined, min: number): { text: string; detail?: string } {
  if (!r || r.den <= 0) return { text: '–' }
  const detail = `${r.num}/${r.den}`
  return r.den < min ? { text: 'n/d', detail } : { text: `${Math.round((r.num / r.den) * 100)}%`, detail }
}

// Keputusan tuntas dicetak GK (kkmStatus); dashboard tidak menghitung ulang. Nilai asli dari GK hanya "pass" dan "fail"
// (dicek 2026-11-06). Nilai lain tidak ditebak artinya: ditampilkan apa adanya.
export function kkmDecision(status?: string): string {
  if (!status) return ''
  const s = status.toLowerCase()
  if (s === 'pass') return 'tuntas (GK)'
  if (s === 'fail') return 'tidak tuntas (GK)'
  return `${status} (GK)`
}

// Label baris nilai akhir. Nilai dari sesi yang mencakup term (bukan sesi term) adalah nilai berjalan, bukan nilai akhir term.
export function finalGradesLabel(info?: FinalGradesInfo): string {
  return info?.scope === 'enclosing' ? 'Nilai akhir berjalan (GK)' : 'Nilai akhir (GK)'
}

// Catatan di atas tabel untuk nilai berjalan; kosong bila nilainya memang nilai akhir term.
export function finalGradesNote(info: FinalGradesInfo | undefined, periodLabel: string): string {
  if (info?.scope !== 'enclosing') return ''
  const asOf = info.as_of ? `, dihitung ${fmtDate(info.as_of)}` : ''
  return `Guru Kreator belum punya sesi per term, jadi baris "Nilai akhir berjalan (GK)" adalah nilai sesi ${info.session_title}${asOf}, bukan nilai akhir ${periodLabel}. Nilainya terus berubah selama sesi berjalan.`
}

export type FinalGradeView = { state: 'none' | 'pending' | 'empty' | 'final'; score?: string; letter?: string; decision?: string }
// Keadaan baris "Nilai akhir (GK)": tidak ada, belum final, selesai tetapi kosong (data asli: sekitar 15% baris done tanpa skor,
// huruf, dan keputusan), atau final (skor dan/atau huruf, dengan atau tanpa keputusan).
export function finalGradeView(g?: FinalGrade): FinalGradeView {
  if (!g) return { state: 'none' }
  if (!g.final) return { state: 'pending' }
  if (g.score == null && !g.letter) return { state: 'empty' }
  return {
    state: 'final',
    score: g.score == null ? undefined : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(g.score),
    letter: g.letter || undefined,
    decision: kkmDecision(g.kkm_status) || undefined,
  }
}
