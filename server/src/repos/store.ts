import type { SQLInputValue } from 'node:sqlite'
import { db, withTransaction } from '../db/index.js'
import type {
  AiProfileRecord,
  AlertHit,
  CardRecord,
  CardRecordKind,
  DailyLog,
  LearningStateLevel,
  RadarScores,
  Role,
  RuleMetrics,
  StateEvent,
  Student,
  UserPublic,
} from '../types.js'

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

type StudentRow = {
  id: string
  name: string
  gender: string
  age: number
  class_name: string
  enroll_date: string
  status: string
  phone: string | null
  note: string | null
  education: string | null
  major: string | null
  graduation_date: string | null
  leave_class_date: string | null
  contract_feedback: string | null
  contracted: string | null
  contract_date: string | null
  not_contract_reason: string | null
  tags_json: string
  personality_json: string | null
  radar_json: string | null
  composite: number | null
  state_level: string | null
  state_color: string | null
  alerts_json: string | null
}

export function rowToStudent(row: StudentRow): Student {
  const contracted = row.contracted
  return {
    id: row.id,
    name: row.name,
    gender: row.gender as Student['gender'],
    age: row.age,
    className: row.class_name,
    enrollDate: row.enroll_date,
    status: row.status as Student['status'],
    phone: row.phone ?? undefined,
    note: row.note ?? undefined,
    education: row.education ?? undefined,
    major: row.major ?? undefined,
    graduationDate: row.graduation_date ?? undefined,
    leaveClassDate: row.leave_class_date ?? undefined,
    contractFeedback: row.contract_feedback ?? undefined,
    contracted:
      contracted === '是' || contracted === '否' ? contracted : ('' as const),
    contractDate: row.contract_date ?? undefined,
    notContractReason: row.not_contract_reason ?? undefined,
    tags: parseJson(row.tags_json, []),
    personality: parseJson(row.personality_json, undefined),
  }
}

export function rowToMetrics(row: StudentRow): RuleMetrics | null {
  if (!row.radar_json || row.composite == null || !row.state_level) return null
  return {
    radar: parseJson<RadarScores>(row.radar_json, {
      attendance: 0,
      homework: 0,
      participation: 0,
      mastery: 0,
      progress: 0,
    }),
    composite: row.composite,
    alerts: parseJson<AlertHit[]>(row.alerts_json, []),
    state: {
      level: row.state_level as LearningStateLevel,
      color: (row.state_color as RuleMetrics['state']['color']) || 'gray',
    },
  }
}

export function getUserClasses(userId: string): string[] {
  return (
    db
      .prepare('SELECT class_name FROM user_classes WHERE user_id = ?')
      .all(userId) as Array<{ class_name: string }>
  ).map((r) => r.class_name)
}

export function getUserPublic(userId: string): UserPublic | null {
  const row = db
    .prepare('SELECT id, username, display_name, role FROM users WHERE id = ?')
    .get(userId) as
    | { id: string; username: string; display_name: string; role: string }
    | undefined
  if (!row) return null
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role as UserPublic['role'],
    classes: getUserClasses(userId),
  }
}

export function countUsers(): number {
  const r = db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }
  return r.c
}

export function findUserByUsername(username: string) {
  return db
    .prepare(
      'SELECT id, username, password_hash, display_name, role FROM users WHERE username = ?',
    )
    .get(username) as
    | {
        id: string
        username: string
        password_hash: string
        display_name: string
        role: string
      }
    | undefined
}

export function createUser(input: {
  id: string
  username: string
  passwordHash: string
  displayName: string
  role: Role
  classes?: string[]
}) {
  withTransaction(() => {
    db.prepare(
      `INSERT INTO users (id, username, password_hash, display_name, role)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(
      input.id,
      input.username,
      input.passwordHash,
      input.displayName,
      input.role,
    )
    const ins = db.prepare(
      'INSERT INTO user_classes (user_id, class_name) VALUES (?, ?)',
    )
    for (const c of input.classes ?? []) {
      ins.run(input.id, c)
    }
  })
}

export function updateUserPassword(userId: string, passwordHash: string) {
  db.prepare(
    `UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`,
  ).run(passwordHash, userId)
}

export function setUserClasses(userId: string, classes: string[]) {
  withTransaction(() => {
    db.prepare('DELETE FROM user_classes WHERE user_id = ?').run(userId)
    const ins = db.prepare(
      'INSERT INTO user_classes (user_id, class_name) VALUES (?, ?)',
    )
    for (const c of classes) ins.run(userId, c)
  })
}

export function listUsers(): UserPublic[] {
  const rows = db
    .prepare('SELECT id, username, display_name, role FROM users ORDER BY created_at')
    .all() as Array<{
    id: string
    username: string
    display_name: string
    role: string
  }>
  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    role: r.role as UserPublic['role'],
    classes: getUserClasses(r.id),
  }))
}

export function listStudents(opts: {
  q?: string
  className?: string
  status?: string
  allowedClasses?: string[] | null
}): Array<Student & { metrics: RuleMetrics | null }> {
  const where: string[] = []
  const params: SQLInputValue[] = []

  if (opts.allowedClasses) {
    if (opts.allowedClasses.length === 0) return []
    where.push(`class_name IN (${opts.allowedClasses.map(() => '?').join(',')})`)
    params.push(...opts.allowedClasses)
  }
  if (opts.className) {
    where.push('class_name = ?')
    params.push(opts.className)
  }
  if (opts.status) {
    where.push('status = ?')
    params.push(opts.status)
  }
  if (opts.q) {
    where.push('(name LIKE ? OR id LIKE ?)')
    params.push(`%${opts.q}%`, `%${opts.q}%`)
  }

  const sql = `SELECT * FROM students ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY class_name, name`
  const rows = db.prepare(sql).all(...params) as StudentRow[]
  return rows.map((r) => ({ ...rowToStudent(r), metrics: rowToMetrics(r) }))
}

export function getStudent(id: string): Student | null {
  const row = db.prepare('SELECT * FROM students WHERE id = ?').get(id) as
    | StudentRow
    | undefined
  return row ? rowToStudent(row) : null
}

export function getStudentRow(id: string): StudentRow | null {
  return (
    (db.prepare('SELECT * FROM students WHERE id = ?').get(id) as StudentRow | undefined) ??
    null
  )
}

export function upsertStudent(student: Student) {
  db.prepare(
    `INSERT INTO students (
      id, name, gender, age, class_name, enroll_date, status,
      phone, note,
      education, major, graduation_date, leave_class_date,
      contract_feedback, contracted, contract_date, not_contract_reason,
      tags_json, personality_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, gender=excluded.gender, age=excluded.age,
      class_name=excluded.class_name, enroll_date=excluded.enroll_date,
      status=excluded.status, phone=excluded.phone, note=excluded.note,
      education=excluded.education, major=excluded.major,
      graduation_date=excluded.graduation_date, leave_class_date=excluded.leave_class_date,
      contract_feedback=excluded.contract_feedback, contracted=excluded.contracted,
      contract_date=excluded.contract_date, not_contract_reason=excluded.not_contract_reason,
      tags_json=excluded.tags_json, personality_json=excluded.personality_json,
      updated_at=datetime('now')`,
  ).run(
    student.id,
    student.name,
    student.gender,
    student.age,
    student.className,
    student.enrollDate,
    student.status,
    student.phone ?? null,
    student.note ?? null,
    student.education ?? null,
    student.major ?? null,
    student.graduationDate ?? null,
    student.leaveClassDate ?? null,
    student.contractFeedback ?? null,
    student.contracted || null,
    student.contractDate ?? null,
    student.notContractReason ?? null,
    JSON.stringify(student.tags ?? []),
    student.personality ? JSON.stringify(student.personality) : null,
  )
}

export function patchStudent(id: string, patch: Partial<Student>) {
  const cur = getStudent(id)
  if (!cur) return null
  const next: Student = {
    ...cur,
    ...patch,
    id,
    tags: patch.tags ?? cur.tags,
  }
  upsertStudent(next)
  return next
}

/**
 * 删除学生档案（含日志/状态事件/AI 画像/学籍卡记录，外键级联）。
 * 返回是否真的删除了记录。
 */
export function deleteStudent(id: string): boolean {
  const r = db.prepare('DELETE FROM students WHERE id = ?').run(id)
  return Number(r.changes) > 0
}

export function listLogs(studentId: string, days = 21): DailyLog[] {
  const rows = db
    .prepare(
      `SELECT * FROM daily_logs WHERE student_id = ?
       ORDER BY log_date ASC`,
    )
    .all(studentId) as Array<{
    student_id: string
    log_date: string
    weekday: string
    attendance: string
    duration_min: number
    homework: string
    hw_score: number | null
    class_perf: number
    comment: string
    activity: number
  }>

  const all = rows.map((r) => ({
    studentId: r.student_id,
    date: r.log_date,
    weekday: r.weekday,
    attendance: r.attendance as DailyLog['attendance'],
    durationMin: r.duration_min,
    homework: r.homework as DailyLog['homework'],
    hwScore: r.hw_score,
    classPerf: r.class_perf,
    comment: r.comment,
    activity: r.activity,
  }))
  return all.slice(-days)
}

export function upsertLog(log: DailyLog) {
  db.prepare(
    `INSERT INTO daily_logs (
      student_id, log_date, weekday, attendance, duration_min,
      homework, hw_score, class_perf, comment, activity
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(student_id, log_date) DO UPDATE SET
      weekday=excluded.weekday, attendance=excluded.attendance,
      duration_min=excluded.duration_min, homework=excluded.homework,
      hw_score=excluded.hw_score, class_perf=excluded.class_perf,
      comment=excluded.comment, activity=excluded.activity`,
  ).run(
    log.studentId,
    log.date,
    log.weekday,
    log.attendance,
    log.durationMin,
    log.homework,
    log.hwScore,
    log.classPerf,
    log.comment,
    log.activity,
  )
}

export function saveMetrics(studentId: string, metrics: RuleMetrics) {
  db.prepare(
    `UPDATE students SET
      radar_json = ?, composite = ?, state_level = ?, state_color = ?,
      alerts_json = ?, metrics_updated_at = datetime('now'), updated_at = datetime('now')
     WHERE id = ?`,
  ).run(
    JSON.stringify(metrics.radar),
    metrics.composite,
    metrics.state.level,
    metrics.state.color,
    JSON.stringify(metrics.alerts),
    studentId,
  )
}

export function listStateEvents(studentId: string): StateEvent[] {
  const rows = db
    .prepare(
      `SELECT * FROM state_events WHERE student_id = ?
       ORDER BY created_at DESC, id DESC`,
    )
    .all(studentId) as Array<{
    student_id: string
    event_date: string
    from_level: string | null
    to_level: string | null
    text: string
  }>
  return rows.map((r) => ({
    studentId: r.student_id,
    date: r.event_date,
    text: r.text,
    fromLevel: (r.from_level as LearningStateLevel) || undefined,
    toLevel: (r.to_level as LearningStateLevel) || undefined,
  }))
}

export function appendStateEvent(event: StateEvent) {
  db.prepare(
    `INSERT INTO state_events (student_id, event_date, from_level, to_level, text)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(
    event.studentId,
    event.date,
    event.fromLevel ?? null,
    event.toLevel ?? null,
    event.text,
  )
}

export function getLatestAiProfile(studentId: string): AiProfileRecord | null {
  const row = db
    .prepare(
      `SELECT * FROM ai_profiles WHERE student_id = ?
       ORDER BY created_at DESC, id DESC LIMIT 1`,
    )
    .get(studentId) as
    | {
        id: number
        student_id: string
        summary: string
        behavior_tags: string
        learner_type: string
        communication_tips: string
        parent_engagement_advice: string
        risk_narrative: string
        suggested_actions: string
        confidence: string
        model: string
        prompt_version: string
        created_at: string
      }
    | undefined
  if (!row) return null
  return {
    id: row.id,
    studentId: row.student_id,
    summary: row.summary,
    behaviorTags: parseJson(row.behavior_tags, []),
    learnerType: row.learner_type,
    communicationTips: row.communication_tips,
    parentEngagementAdvice: row.parent_engagement_advice,
    riskNarrative: row.risk_narrative,
    suggestedActions: parseJson(row.suggested_actions, []),
    confidence: row.confidence as AiProfileRecord['confidence'],
    model: row.model,
    promptVersion: row.prompt_version,
    createdAt: row.created_at,
  }
}

export function listAiProfiles(studentId: string): AiProfileRecord[] {
  const rows = db
    .prepare(
      `SELECT * FROM ai_profiles WHERE student_id = ?
       ORDER BY created_at DESC, id DESC LIMIT 20`,
    )
    .all(studentId) as Array<{
    id: number
    student_id: string
    summary: string
    behavior_tags: string
    learner_type: string
    communication_tips: string
    parent_engagement_advice: string
    risk_narrative: string
    suggested_actions: string
    confidence: string
    model: string
    prompt_version: string
    created_at: string
  }>
  return rows.map((row) => ({
    id: row.id,
    studentId: row.student_id,
    summary: row.summary,
    behaviorTags: parseJson(row.behavior_tags, []),
    learnerType: row.learner_type,
    communicationTips: row.communication_tips,
    parentEngagementAdvice: row.parent_engagement_advice,
    riskNarrative: row.risk_narrative,
    suggestedActions: parseJson(row.suggested_actions, []),
    confidence: row.confidence as AiProfileRecord['confidence'],
    model: row.model,
    promptVersion: row.prompt_version,
    createdAt: row.created_at,
  }))
}

export function saveAiProfile(record: AiProfileRecord) {
  db.prepare(
    `INSERT INTO ai_profiles (
      student_id, summary, behavior_tags, learner_type, communication_tips,
      parent_engagement_advice, risk_narrative, suggested_actions,
      confidence, model, prompt_version, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    record.studentId,
    record.summary,
    JSON.stringify(record.behaviorTags),
    record.learnerType,
    record.communicationTips,
    record.parentEngagementAdvice,
    record.riskNarrative,
    JSON.stringify(record.suggestedActions),
    record.confidence,
    record.model,
    record.promptVersion,
    record.createdAt,
  )
}

export function listClassNames(allowedClasses?: string[] | null): string[] {
  // 优先班级主数据（启用中）
  const rows = db
    .prepare(
      `SELECT name FROM classes WHERE status = 'active' ORDER BY name`,
    )
    .all() as Array<{ name: string }>
  let names = rows.map((r) => r.name)

  // 兼容：主数据为空时回退学生表去重
  if (!names.length) {
    names = (
      db
        .prepare('SELECT DISTINCT class_name AS name FROM students ORDER BY class_name')
        .all() as Array<{ name: string }>
    ).map((r) => r.name)
  }

  if (allowedClasses) {
    const set = new Set(allowedClasses)
    return names.filter((n) => set.has(n))
  }
  return names
}

export type ClassRow = {
  id: string
  name: string
  status: 'active' | 'disabled'
  createdAt: string
  studentCount: number
}

export function listClassesManage(): ClassRow[] {
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.status, c.created_at,
        (SELECT COUNT(*) FROM students s WHERE s.class_name = c.name) AS student_count
       FROM classes c
       ORDER BY c.status ASC, c.name ASC`,
    )
    .all() as Array<{
    id: string
    name: string
    status: string
    created_at: string
    student_count: number
  }>
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    status: r.status as 'active' | 'disabled',
    createdAt: r.created_at,
    studentCount: r.student_count,
  }))
}

export function getClassById(id: string) {
  return db.prepare('SELECT id, name, status FROM classes WHERE id = ?').get(id) as
    | { id: string; name: string; status: string }
    | undefined
}

export function getClassByName(name: string) {
  return db.prepare('SELECT id, name, status FROM classes WHERE name = ?').get(name) as
    | { id: string; name: string; status: string }
    | undefined
}

export function createClass(id: string, name: string) {
  db.prepare(
    `INSERT INTO classes (id, name, status) VALUES (?, ?, 'active')`,
  ).run(id, name)
}

export function updateClass(
  id: string,
  patch: { name?: string; status?: 'active' | 'disabled' },
) {
  const cur = getClassById(id)
  if (!cur) return null
  const nextName = patch.name?.trim() || cur.name
  const nextStatus = patch.status || (cur.status as 'active' | 'disabled')

  withTransaction(() => {
    if (nextName !== cur.name) {
      db.prepare('UPDATE students SET class_name = ? WHERE class_name = ?').run(
        nextName,
        cur.name,
      )
      db.prepare('UPDATE user_classes SET class_name = ? WHERE class_name = ?').run(
        nextName,
        cur.name,
      )
    }
    db.prepare('UPDATE classes SET name = ?, status = ? WHERE id = ?').run(
      nextName,
      nextStatus,
      id,
    )
  })
  return getClassById(id)
}

export function deleteClass(id: string): { ok: boolean; reason?: string } {
  const cur = getClassById(id)
  if (!cur) return { ok: false, reason: '班级不存在' }
  const cnt = (
    db
      .prepare('SELECT COUNT(*) AS c FROM students WHERE class_name = ?')
      .get(cur.name) as { c: number }
  ).c
  if (cnt > 0) return { ok: false, reason: `仍有 ${cnt} 名学生在该班，无法删除` }
  db.prepare('DELETE FROM user_classes WHERE class_name = ?').run(cur.name)
  db.prepare('DELETE FROM classes WHERE id = ?').run(id)
  return { ok: true }
}

export function computeKpis(allowedClasses?: string[] | null, className?: string) {
  const students = listStudents({ allowedClasses, className })
  const total = students.length
  const active = students.filter((s) => s.status === '在读').length
  const warnRisk = students.filter(
    (s) =>
      s.status === '在读' &&
      (s.metrics?.state.level === '预警' ||
        s.metrics?.state.level === '流失风险'),
  ).length
  const onLeave = students.filter(
    (s) => s.status === '请假' || s.status === '休学',
  ).length
  return { total, active, warnRisk, onLeave }
}

function rowToCardRecord(row: {
  id: number
  student_id: string
  kind: string
  record_time: string
  location: string
  participants: string
  content: string
  created_at: string
  created_by: string | null
}): CardRecord {
  return {
    id: row.id,
    studentId: row.student_id,
    kind: row.kind as CardRecordKind,
    recordTime: row.record_time,
    location: row.location,
    participants: row.participants,
    content: row.content,
    createdAt: row.created_at,
    createdBy: row.created_by ?? undefined,
  }
}

export function listCardRecords(
  studentId: string,
  kind?: CardRecordKind,
): CardRecord[] {
  if (kind) {
    const rows = db
      .prepare(
        `SELECT * FROM card_records WHERE student_id = ? AND kind = ?
         ORDER BY record_time DESC, id DESC`,
      )
      .all(studentId, kind) as Array<Parameters<typeof rowToCardRecord>[0]>
    return rows.map(rowToCardRecord)
  }
  const rows = db
    .prepare(
      `SELECT * FROM card_records WHERE student_id = ?
       ORDER BY record_time DESC, id DESC`,
    )
    .all(studentId) as Array<Parameters<typeof rowToCardRecord>[0]>
  return rows.map(rowToCardRecord)
}

export function getCardRecord(id: number, studentId: string): CardRecord | null {
  const row = db
    .prepare('SELECT * FROM card_records WHERE id = ? AND student_id = ?')
    .get(id, studentId) as Parameters<typeof rowToCardRecord>[0] | undefined
  return row ? rowToCardRecord(row) : null
}

export function createCardRecord(input: {
  studentId: string
  kind: CardRecordKind
  recordTime: string
  location: string
  participants: string
  content: string
  createdBy?: string
}): CardRecord {
  const result = db
    .prepare(
      `INSERT INTO card_records (
        student_id, kind, record_time, location, participants, content, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.studentId,
      input.kind,
      input.recordTime,
      input.location,
      input.participants,
      input.content,
      input.createdBy ?? null,
    )
  const row = db
    .prepare('SELECT * FROM card_records WHERE id = ?')
    .get(Number(result.lastInsertRowid)) as Parameters<typeof rowToCardRecord>[0]
  return rowToCardRecord(row)
}

export function deleteCardRecord(id: number, studentId: string): boolean {
  const r = db
    .prepare('DELETE FROM card_records WHERE id = ? AND student_id = ?')
    .run(id, studentId)
  return Number(r.changes) > 0
}

export function getSetting(key: string): string | null {
  const row = db
    .prepare('SELECT value FROM app_settings WHERE key = ?')
    .get(key) as { value: string } | undefined
  return row?.value ?? null
}

export function setSetting(key: string, value: string) {
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, value)
}

export function deleteSetting(key: string) {
  db.prepare('DELETE FROM app_settings WHERE key = ?').run(key)
}

export type LlmSettingsStored = {
  apiKey: string
  baseUrl: string
  model: string
  cooldownHours: number
}

export function getLlmSettingsRaw(): Partial<LlmSettingsStored> {
  const apiKey = getSetting('llm_api_key')
  const baseUrl = getSetting('llm_base_url')
  const model = getSetting('llm_model')
  const cooldown = getSetting('ai_cooldown_hours')
  const out: Partial<LlmSettingsStored> = {}
  if (apiKey !== null) out.apiKey = apiKey
  if (baseUrl !== null) out.baseUrl = baseUrl
  if (model !== null) out.model = model
  if (cooldown !== null && cooldown !== '') {
    const n = Number(cooldown)
    if (Number.isFinite(n) && n >= 0) out.cooldownHours = n
  }
  return out
}

export function saveLlmSettings(patch: {
  apiKey?: string | null
  baseUrl?: string
  model?: string
  cooldownHours?: number
  clearApiKey?: boolean
}) {
  if (patch.clearApiKey) {
    setSetting('llm_api_key', '')
  } else if (typeof patch.apiKey === 'string' && patch.apiKey.length > 0) {
    setSetting('llm_api_key', patch.apiKey)
  }
  if (typeof patch.baseUrl === 'string' && patch.baseUrl.trim()) {
    setSetting('llm_base_url', patch.baseUrl.trim().replace(/\/$/, ''))
  }
  if (typeof patch.model === 'string' && patch.model.trim()) {
    setSetting('llm_model', patch.model.trim())
  }
  if (typeof patch.cooldownHours === 'number' && Number.isFinite(patch.cooldownHours)) {
    setSetting('ai_cooldown_hours', String(Math.max(0, patch.cooldownHours)))
  }
}

