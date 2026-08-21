import type { SQLInputValue } from 'node:sqlite'
import { db, withTransaction } from '../db/index.js'
import type {
  AiProfileRecord,
  AlertHit,
  CardRecord,
  CardRecordKind,
  ClassAnalysisRecord,
  ClassAnalysisSnapshot,
  DailyLog,
  LearningState,
  LearningStateLevel,
  Role,
  RuleMetrics,
  StateEvent,
  Student,
  SurveySubmission,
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
  survey_json: string | null
  tags_json: string
  personality_json: string | null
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
    survey: row.survey_json ? parseJson<Record<string, unknown>>(row.survey_json, {}) : undefined,
    tags: parseJson(row.tags_json, []),
    personality: parseJson(row.personality_json, undefined),
  }
}

export function rowToMetrics(row: StudentRow): RuleMetrics | null {
  if (!row.state_level) return null
  return {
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
  stateLevel?: string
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
    const parts = opts.className.split(',').map((c) => c.trim()).filter(Boolean)
    if (parts.length === 1) {
      where.push('class_name = ?')
      params.push(parts[0])
    } else if (parts.length > 1) {
      where.push(`class_name IN (${parts.map(() => '?').join(',')})`)
      params.push(...parts)
    }
  }
  if (opts.status) {
    where.push('status = ?')
    params.push(opts.status)
  }
  if (opts.stateLevel) {
    where.push('state_level = ?')
    params.push(opts.stateLevel)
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

export function getStudentByNameAndClass(name: string, className: string): Student | null {
  const row = db.prepare('SELECT * FROM students WHERE name = ? AND class_name = ?').get(name, className) as
    | StudentRow
    | undefined
  return row ? rowToStudent(row) : null
}

/** 按手机号 + 班级匹配学籍学生，用于问卷合并且作为唯一识别依据 */
export function getStudentByPhoneAndClass(phone: string, className: string): Student | null {
  const row = db.prepare('SELECT * FROM students WHERE phone = ? AND class_name = ?').get(phone, className) as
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
      survey_json, tags_json, personality_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      name=excluded.name, gender=excluded.gender, age=excluded.age,
      class_name=excluded.class_name, enroll_date=excluded.enroll_date,
      status=excluded.status, phone=excluded.phone, note=excluded.note,
      education=excluded.education, major=excluded.major,
      graduation_date=excluded.graduation_date, leave_class_date=excluded.leave_class_date,
      contract_feedback=excluded.contract_feedback, contracted=excluded.contracted,
      contract_date=excluded.contract_date, not_contract_reason=excluded.not_contract_reason,
      survey_json=excluded.survey_json, tags_json=excluded.tags_json, personality_json=excluded.personality_json,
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
    student.survey ? JSON.stringify(student.survey) : null,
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
    comment: string
    activity: number
  }>

  const all = rows.map((r) => ({
    studentId: r.student_id,
    date: r.log_date,
    weekday: r.weekday,
    attendance: r.attendance as DailyLog['attendance'],
    comment: r.comment,
    activity: r.activity,
  }))
  return all.slice(-days)
}

export function upsertLog(log: DailyLog) {
  db.prepare(
    `INSERT INTO daily_logs (
      student_id, log_date, weekday, attendance, comment, activity
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(student_id, log_date) DO UPDATE SET
      weekday=excluded.weekday, attendance=excluded.attendance,
      comment=excluded.comment, activity=excluded.activity`,
  ).run(
    log.studentId,
    log.date,
    log.weekday,
    log.attendance,
    log.comment,
    log.activity,
  )
}

export function saveMetrics(studentId: string, metrics: RuleMetrics) {
  db.prepare(
    `UPDATE students SET
      state_level = ?, state_color = ?,
      alerts_json = ?, metrics_updated_at = datetime('now'), updated_at = datetime('now')
     WHERE id = ?`,
  ).run(
    metrics.state.level,
    metrics.state.color,
    JSON.stringify(metrics.alerts),
    studentId,
  )
}

/** 读取当前手动标记的学习状态 */
export function getStudentState(studentId: string): LearningState | null {
  const row = db
    .prepare('SELECT state_level, state_color FROM students WHERE id = ?')
    .get(studentId) as
    | { state_level: string | null; state_color: string | null }
    | undefined
  if (!row || !row.state_level) return null
  return {
    level: row.state_level as LearningStateLevel,
    color: (row.state_color as LearningState['color']) || 'gray',
  }
}

/** 手动标记学习状态 */
export function setStudentState(
  studentId: string,
  level: LearningStateLevel,
  color: LearningState['color'],
) {
  db.prepare(
    `UPDATE students SET state_level = ?, state_color = ?, metrics_updated_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`,
  ).run(level, color, studentId)
}

/** 近 N 天请假/迟到明细（按学生分组，每生最多 4 条，按日期倒序） */
export function listRecentAttendanceAnomalies(
  days: number,
): Map<string, Array<{ date: string; attendance: string }>> {
  const since = new Date(Date.now() - (days - 1) * 86400000)
    .toISOString()
    .slice(0, 10)
  const rows = db
    .prepare(
      `SELECT student_id, log_date, attendance FROM daily_logs
       WHERE attendance IN ('请假','迟到') AND log_date >= ?
       ORDER BY student_id, log_date DESC`,
    )
    .all(since) as Array<{
    student_id: string
    log_date: string
    attendance: string
  }>
  const map = new Map<string, Array<{ date: string; attendance: string }>>()
  for (const r of rows) {
    let arr = map.get(r.student_id)
    if (!arr) {
      arr = []
      map.set(r.student_id, arr)
    }
    if (arr.length < 4) arr.push({ date: r.log_date, attendance: r.attendance })
  }
  return map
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
        student_category: string
        teaching_strategy: string
        payment_level: string
        payment_reason: string
        payment_strategy: string
        homeroom_strategy: string
        instructor_strategy: string
        assistant_strategy: string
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
    studentCategory: row.student_category as AiProfileRecord['studentCategory'],
    teachingStrategy: row.teaching_strategy,
    paymentLevel: row.payment_level as AiProfileRecord['paymentLevel'],
    paymentReason: row.payment_reason,
    paymentStrategy: row.payment_strategy,
    homeroomStrategy: row.homeroom_strategy,
    instructorStrategy: row.instructor_strategy,
    assistantStrategy: row.assistant_strategy,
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
    student_category: string
    teaching_strategy: string
    payment_level: string
    payment_reason: string
    payment_strategy: string
    homeroom_strategy: string
    instructor_strategy: string
    assistant_strategy: string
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
    studentCategory: row.student_category as AiProfileRecord['studentCategory'],
    teachingStrategy: row.teaching_strategy,
    paymentLevel: row.payment_level as AiProfileRecord['paymentLevel'],
    paymentReason: row.payment_reason,
    paymentStrategy: row.payment_strategy,
    homeroomStrategy: row.homeroom_strategy,
    instructorStrategy: row.instructor_strategy,
    assistantStrategy: row.assistant_strategy,
    model: row.model,
    promptVersion: row.prompt_version,
    createdAt: row.created_at,
  }))
}

export function saveAiProfile(record: AiProfileRecord) {
  db.prepare(
    `INSERT INTO ai_profiles (
      student_id, summary, behavior_tags, learner_type, communication_tips,
      parent_engagement_advice, risk_narrative, suggested_actions, confidence,
      student_category, teaching_strategy, payment_level, payment_reason,
      payment_strategy, homeroom_strategy, instructor_strategy, assistant_strategy,
      model, prompt_version, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
    record.studentCategory,
    record.teachingStrategy,
    record.paymentLevel,
    record.paymentReason,
    record.paymentStrategy,
    record.homeroomStrategy,
    record.instructorStrategy,
    record.assistantStrategy,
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

// KPI 一律按学习状态统计（试听/正常/流失/毕业），学籍不再作为统计维度，避免展示重复
export function computeKpis(allowedClasses?: string[] | null, className?: string) {
  const students = listStudents({ allowedClasses, className })
  const total = students.length
  const byLevel = (lv: string) =>
    students.filter((s) => s.metrics?.state.level === lv).length
  return {
    total,
    trial: byLevel('试听'),
    normal: byLevel('正常'),
    risk: byLevel('流失'),
    graduated: byLevel('毕业'),
  }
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
  recorder_type: string | null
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
    recorderType: row.recorder_type ?? undefined,
  }
}

export function listCardRecords(
  studentId: string,
  kind?: CardRecordKind,
  page = 1,
  pageSize = 10,
): { records: CardRecord[]; total: number } {
  const offset = (page - 1) * pageSize
  const whereClause = kind
    ? 'WHERE student_id = ? AND kind = ?'
    : 'WHERE student_id = ?'
  const params: SQLInputValue[] = kind ? [studentId, kind] : [studentId]

  const countRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM card_records ${whereClause}`)
    .get(...params) as { cnt: number }
  const total = countRow.cnt

  const rows = db
    .prepare(
      `SELECT * FROM card_records ${whereClause}
       ORDER BY record_time DESC, id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, pageSize, offset) as Array<Parameters<typeof rowToCardRecord>[0]>

  return { records: rows.map(rowToCardRecord), total }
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
  recorderType?: string
}): CardRecord {
  const result = db
    .prepare(
      `INSERT INTO card_records (
        student_id, kind, record_time, location, participants, content, created_by, recorder_type
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.studentId,
      input.kind,
      input.recordTime,
      input.location,
      input.participants,
      input.content,
      input.createdBy ?? null,
      input.recorderType ?? null,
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
}

export function getLlmSettingsRaw(): Partial<LlmSettingsStored> {
  const apiKey = getSetting('llm_api_key')
  const baseUrl = getSetting('llm_base_url')
  const model = getSetting('llm_model')
  const out: Partial<LlmSettingsStored> = {}
  if (apiKey !== null) out.apiKey = apiKey
  if (baseUrl !== null) out.baseUrl = baseUrl
  if (model !== null) out.model = model
  return out
}

export function saveLlmSettings(patch: {
  apiKey?: string | null
  baseUrl?: string
  model?: string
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
}

/* ============================= 班级级分析结果 ============================= */

export function saveClassAnalysis(
  className: string,
  snapshot: ClassAnalysisSnapshot,
  createdBy?: string,
) {
  db.prepare(
    `INSERT INTO class_analyses (class_name, snapshot, total, created_by)
     VALUES (?, ?, ?, ?)`,
  ).run(className, JSON.stringify(snapshot), snapshot.total, createdBy ?? null)
}

/** 生成空默认画像，供 LLM 缺失/非法学生结果兜底 */
export function fallbackClassStudent(id: string, name: string): ClassAnalysisSnapshot['students'][number] {
  return {
    id,
    name,
    ok: false,
    summary: '本次一键分析未能生成该生画像（模型输出缺失或格式非法）。',
    behaviorTags: ['待补充'],
    learnerType: '依据不足',
    communicationTips: '建议结合出勤与课堂表现人工补充跟进。',
    parentEngagementAdvice: '建议班主任主动沟通一次，补充画像。',
    riskNarrative: '本次未能生成风险判定，请人工核对。',
    suggestedActions: ['重新对该生单独生成分析', '人工核对考勤与沟通记录'],
    confidence: 'low',
    studentCategory: '正常',
    teachingStrategy: '',
    paymentLevel: '需关注',
    paymentReason: '未能生成判定，依据不足。',
    paymentStrategy: '由班主任在试听期内主动摸底付费意向。',
    homeroomStrategy: '班主任主动与家长沟通，补全画像。',
    instructorStrategy: '讲师结合课堂表现观察。',
    assistantStrategy: '助教做一次 1 对 1 沟通。',
  }
}

export function listClassAnalyses(
  className: string,
  limit = 20,
): ClassAnalysisRecord[] {
  const rows = db
    .prepare(
      `SELECT id, class_name, snapshot, created_at FROM class_analyses
       WHERE class_name = ? ORDER BY created_at DESC, id DESC LIMIT ?`,
    )
    .all(className, limit) as Array<{
    id: number
    class_name: string
    snapshot: string
    created_at: string
  }>
  return rows.map((r) => ({
    id: r.id,
    className: r.class_name,
    snapshot: parseJson<ClassAnalysisSnapshot>(r.snapshot, {
      className: r.class_name,
      total: 0,
      ok: 0,
      generatedAt: r.created_at,
      model: '',
      promptVersion: '',
      distribution: { studentCategory: { 正常: 0, 特殊: 0 }, paymentLevel: { 正常: 0, 需关注: 0, 缴费困难: 0 } },
      riskStudents: [],
      students: [],
    }),
    createdAt: r.created_at,
  }))
}

/* ============================= 内置问卷模块 ============================= */

type SurveyRow = {
  id: number
  class_name: string
  student_name: string
  data_json: string
  merged_student_id: string | null
  status: string
  submitted_at: string
  merged_at: string | null
}

function rowToSurvey(row: SurveyRow): SurveySubmission {
  return {
    id: row.id,
    className: row.class_name,
    studentName: row.student_name,
    data: parseJson<Record<string, unknown>>(row.data_json, {}),
    mergedStudentId: row.merged_student_id ?? undefined,
    status: row.status as SurveySubmission['status'],
    submittedAt: row.submitted_at,
    mergedAt: row.merged_at ?? undefined,
  }
}

export function createSurveySubmission(input: {
  className: string
  studentName: string
  data: Record<string, unknown>
}): SurveySubmission {
  const result = db
    .prepare(
      `INSERT INTO survey_submissions (class_name, student_name, data_json)
       VALUES (?, ?, ?)`,
    )
    .run(input.className, input.studentName, JSON.stringify(input.data))
  const row = db
    .prepare('SELECT * FROM survey_submissions WHERE id = ?')
    .get(Number(result.lastInsertRowid)) as SurveyRow
  return rowToSurvey(row)
}

export function getSurveySubmission(id: number): SurveySubmission | null {
  const row = db
    .prepare('SELECT * FROM survey_submissions WHERE id = ?')
    .get(id) as SurveyRow | undefined
  return row ? rowToSurvey(row) : null
}

export function listSurveySubmissions(opts: {
  className?: string
  status?: 'pending' | 'merged'
}): SurveySubmission[] {
  const where: string[] = []
  const params: SQLInputValue[] = []
  if (opts.className) {
    where.push('class_name = ?')
    params.push(opts.className)
  }
  if (opts.status) {
    where.push('status = ?')
    params.push(opts.status)
  }
  const sql = `SELECT * FROM survey_submissions ${
    where.length ? `WHERE ${where.join(' AND ')}` : ''
  } ORDER BY submitted_at DESC, id DESC`
  const rows = db.prepare(sql).all(...params) as SurveyRow[]
  return rows.map(rowToSurvey)
}

/** 标记某条答卷为已合并 */
export function markSurveyMerged(id: number, studentId: string) {
  db.prepare(
    `UPDATE survey_submissions SET status = 'merged', merged_student_id = ?, merged_at = datetime('now')
     WHERE id = ?`,
  ).run(studentId, id)
}

/** 删除答卷（已合并的答卷仅删除记录本身，不影响已入档的学籍数据） */
export function deleteSurveySubmission(id: number): boolean {
  const result = db.prepare('DELETE FROM survey_submissions WHERE id = ?').run(id)
  return result.changes > 0
}

/** 学籍档案中的问卷快照写入 */
export function saveSurveyToStudent(studentId: string, data: Record<string, unknown>) {
  db.prepare(
    `UPDATE students SET survey_json = ?, updated_at = datetime('now') WHERE id = ?`,
  ).run(JSON.stringify(data), studentId)
}

