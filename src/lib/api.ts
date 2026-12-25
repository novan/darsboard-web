export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

// Panggilan dari browser: selalu ke asal yang sama (proxy server frontend); cookie sesi ikut otomatis.
export async function get<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
  if (res.status === 401) {
    window.location.assign('/login')
  }
  if (!res.ok) {
    let code = 'error'
    let message = 'Terjadi kesalahan. Coba lagi.'
    try {
      const body = await res.json()
      code = body.error ?? code
      message = body.message ?? message
    } catch {
      /* badan bukan JSON */
    }
    throw new ApiError(res.status, code, message)
  }
  return (await res.json()) as T
}

// ---------- tipe respons ----------

export type Unit = 'TK' | 'SD'

export type Role = 'manajemen' | 'koordinator' | 'guru'

// mapped: akun terhubung ke minimal satu data guru.
export type Me = { id: number; email: string; role: Role; unit: Unit | ''; mapped: boolean }

export type UserItem = {
  id: number
  email: string
  role: Role
  unit: Unit | ''
  active: boolean
  teachers: { id: number; name: string }[]
}

export type TeacherItem = {
  id: number
  name: string
  sources: ('skolu' | 'gk')[]
  // Akun yang memakai guru ini; null bila belum dipetakan.
  user_id: number | null
  classes: { name: string; unit: Unit; homeroom: boolean; subjects: string[] }[]
}

export type Period = {
  key: string
  kind: 'month' | 'term'
  label: string
  start: string
  end: string
  provisional: boolean
}

export type RunInfo = { id: number; computed_at: string; rules_version: string }

export type PeriodsResponse = {
  run: RunInfo
  periods: Period[]
  units: Unit[]
  default: { unit: Unit; period: string }
}

export type Component = {
  key: string
  label: string
  value?: number
  avail: boolean
  reason?: string
  direction: 'membaik' | 'tetap' | 'memburuk' | 'tidak_tersedia'
  direction_reason?: string
  reconstructed?: boolean
  detail?: string
  // Nilai dan kunci periode pembanding (bulan atau term sebelumnya) sebagai acuan angka.
  prev_value?: number
  prev_period?: string
  higher_is_better?: boolean
}

export type FindingSummary = {
  id: string
  area_key: string
  pattern: string
  sentence: string
  impact: number
  rank: number
  scope?: { name: string; grade: string; kind: string; source: string }
  class_names: string[]
  students?: number
  worsening: number
}

export type ColumnKey = 'program' | 'guru' | 'murid' | 'tinjau'

export type SourceState = {
  source: string
  // Sinkronisasi penuh terakhir yang berhasil; stale bila lebih tua dari 36 jam.
  as_of?: string
  stale: boolean
  // Percobaan terakhir (berhasil atau tidak) dan sebab singkat bila gagal.
  last_status?: 'running' | 'succeeded' | 'partial' | 'failed'
  last_attempt?: string
  last_error?: string
  expires_at?: string
  expires_in_days?: number
  expiry_warning: boolean
}

export type AgendaResponse = {
  run: RunInfo
  unit: Unit
  period: Period
  sources: SourceState[]
  pulses: Partial<Record<'commitment' | 'process' | 'outcome', Component[]>>
  columns: Record<ColumnKey, FindingSummary[]>
  initial_per_column: number
  empty: boolean
}

export type Outcome = {
  avail: boolean
  reason?: string
  students: number
  observations: number
  at_ref: number
  share: number
}

export type Signal = { name: string; value: number; avail: boolean; weak: boolean; detail?: string }

export type StudentOutcome = {
  student_id: number
  name: string
  obs: number
  at_ref: number
  behind: boolean
}

export type ClassCell = {
  class_id: number
  class_name: string
  teachers: { id: number; name: string; derived?: boolean }[] | null
  now: Outcome
  prev: Outcome
  process: { status: 'ok' | 'borderline' | 'weak' | 'unavailable'; signals?: Signal[]; relative?: boolean }
  students?: StudentOutcome[]
}

export type Evidence = {
  rules_version: string
  trace?: string[]
  worsening?: number
  scope?: { name: string; grade: string; kind: string; source: string; shared_standards: number }
  classes?: ClassCell[]
  affected_class_ids?: number[]
  thresholds?: { abs_problem_share: number; rel_problem_gap: number }
  history_reconstructed?: boolean
  reference_level?: string
  class_id?: number
  class_name?: string
  students?: { id: number; name: string; scopes: string[] }[]
}

// Rekomendasi tindak lanjut dari playbook sekolah. status 'draft' berarti belum disahkan dari SOP.
export type Recommendation = {
  summary: string
  owner: string
  steps: string[]
  monitor?: string
  status: 'draft' | 'approved'
  version: string
  source: string
}

export type HistoryPoint = { at: string; level: string; label?: string; order: number }

export type StudentHistoryResponse = {
  student: { id: number; name: string; unit: string; class: string | null }
  rubric: { area: string; lessons: { lesson_ref: string; title?: string; series: HistoryPoint[] }[] }[]
  mastery: { subject: string; standards: { code: string; series: HistoryPoint[] }[] }[]
  notes: { mastery_history_since: string }
}

export type Ratio = { num: number; den: number }

// Satu mapel (GK) atau area rubrik (Skolu) satu murid pada periode: penguasaan sampai akhir periode,
// rata-rata nilai tugas periode itu (GK), median/rata-rata level rubrik (Skolu).
export type BookCell = {
  source: 'gk' | 'skolu'
  obs: number
  at_ref: number
  score?: number
  scored?: number
  missing?: number
  zero?: number
  level?: number
  mean_level?: number
}

export type StudentProfile = {
  attendance?: Ratio
  punctuality?: Ratio
  task_completion?: Ratio
  adab?: Ratio
}

// Nilai akhir GK satu mapel pada term. Skor dan kkm_status hanya ada bila final; kkm_status adalah keputusan tuntas
// dari GK apa adanya.
export type FinalGrade = {
  final: boolean
  calc_status: string
  score: number | null
  letter?: string
  kkm_status?: string
  passing_threshold?: number
}

// Asal nilai akhir pada daftar term. scope "term": sesi GK yang cocok dengan term. scope "enclosing": GK belum punya sesi
// per term, jadi yang tampil nilai berjalan sesi yang mencakup term (mis. tahun ajaran); as_of = waktu hitung terbaru.
export type FinalGradesInfo = { scope: 'term' | 'enclosing'; session_title: string; as_of?: string }

// ---------- Progress Status (R1–R19) ----------

export type StatusLevel = 'flourishing' | 'on_track' | 'developing' | 'needs_attention' | ''

// Definisi satu level dari workbook Student Indicators (R1, R3).
export type StatusLevelDef = { id: string; label: string; definition: string }

// Satu penilaian: status satu mapel (akademik/diniyyah) atau satu dimensi SEA.
export type StatusCell = {
  aspect: 'akademik' | 'diniyyah' | 'sea'
  scope: string
  status: StatusLevel
  system?: StatusLevel
  source?: string
  edited?: boolean
  missing?: number
  zero?: number
}

// Support Tier 1/2/3 (workbook Student Indicators, R9/R12).
export type SupportTier = 1 | 2 | 3
export type SupportTierMeta = { label: string; name: string; meaning: string; tone: 'info' | 'warn' | 'danger' }
export const supportTierMeta: Record<SupportTier, SupportTierMeta> = {
  1: { label: 'Tier 1', name: 'Universal Support', meaning: 'Pengajaran kelas yang dibedakan untuk semua murid', tone: 'info' },
  2: { label: 'Tier 2', name: 'Targeted Support', meaning: 'Dukungan terarah untuk murid yang butuh lebih', tone: 'warn' },
  3: { label: 'Tier 3', name: 'Intensive Support', meaning: 'Dukungan intensif dan individual', tone: 'danger' },
}

export type StudentListItem = {
  id: number
  name: string
  class: string
  assessed: number
  behind: number
  behind_scopes: string[]
  // Progress Status: status per mapel/dimensi, Overall (mayoritas), dan Support Tier terbuka.
  cells: StatusCell[]
  overall: StatusLevel
  status_assessed: number
  support_tier?: SupportTier
  subjects: Record<string, BookCell>
  profile: StudentProfile
  // Hanya pada periode term.
  final_grades?: Record<string, FinalGrade>
}

// Ambang yang dipakai teks UI: profil dari konfigurasi.
export type ProfileMin = { days: number; tasks: number; lessons: number }

export type StudentListResponse = {
  run: RunInfo
  unit: Unit
  period: Period
  counts: { total: number }
  classes: string[]
  students: StudentListItem[]
  final_grades_info?: FinalGradesInfo
  reference: {
    gk_level: string
    rubric_order: number
    levels: { order: number; label: string }[]
    kkm: number
    behind_share: number
    min_observations: number
    profile_min: ProfileMin
  }
  status_levels: StatusLevelDef[]
}

// Progress Status satu murid pada satu bulan. overall kosong selama bulan itu belum dibekukan.
export type ProgressStudent = {
  id: number
  name: string
  class: string
  class_id?: number
  cells: StatusCell[]
  overall: StatusLevel
  assessed: number
  support_tier?: SupportTier
  // Overall (semua mapel/dimensi) pada snapshot terbaru Needs Attention: syarat Support Tier.
  needs_support?: boolean
  no_longer_needed?: boolean
  closed?: boolean
}

// Cakupan tulis aktor untuk matriks kontrol UI (U7, KTD7/KTD8a). all = manajemen.
export type EditScope = {
  all: boolean
  classes: Record<string, { homeroom: boolean; scopes: { aspect: string; scope: string }[] }>
}

// Urutan kolom workbook, dikirim backend.
export type ProgressColumn = { aspect: StatusCell['aspect']; scopes: string[] }

export type ProgressStatusResponse = {
  snapshot: boolean
  provisional?: boolean
  period_key: string
  frozen_at?: string
  students: ProgressStudent[]
  levels: StatusLevelDef[]
  aspects: string[]
  dimensions: string[]
  edit_scope?: EditScope
  columns: ProgressColumn[]
  // Bulan snapshot yang menjadi dasar needs_support; kosong bila belum ada snapshot.
  support_period?: string
  // Hanya manajemen: bulan sudah selesai dan belum punya snapshot.
  freezable?: boolean
}

// Rekaman intervensi Support Tier (R12–R15).
export type ProgressIntervention = {
  id: number
  aspect: string
  scope: string
  tier: SupportTier
  identified_gap: string
  objective: string
  action_plan: string
  no_longer_needed: boolean
  opened_at: string
  closed_at?: string
  version: number
  complete: boolean
}

export type ProgressHistoryItem = {
  id: number
  actor_user_id: number
  at: string
  action: string
  period_key?: string
  aspect?: string
  scope_name?: string
  old_value?: unknown
  new_value?: unknown
}

// ---------- /api/students tetap dipakai untuk data nilai/profil; /api/progress/status untuk snapshot ----------
export type FindingResponse = {
  run: RunInfo
  finding: {
    id: string
    unit: Unit
    period: Period
    column: ColumnKey
    pattern: string
    sentence: string
    impact: number
    rules_version: string
  }
  evidence: Evidence
  recommendation: Recommendation | null
}

export type ReportMonth = {
  key: string
  label: string
  provisional: boolean
  pulses: Partial<Record<'commitment' | 'process' | 'outcome', Component[]>>
  findings: Record<ColumnKey | 'total', number>
}

export type ReportResponse = { run: RunInfo; unit: Unit; months: ReportMonth[] }
