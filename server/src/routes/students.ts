import { Router } from 'express'
import { asyncHandler } from '../middleware/asyncHandler.js'
import {
  allowedClassesOf,
  canAccessStudent,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.js'
import * as store from '../repos/store.js'
import { computeActivity } from '../services/rules/engine.js'
import {
  refreshStudentPipeline,
  runAiForStudent,
  type PipelineDeps,
} from '../services/pipeline.js'
import type {
  Attendance,
  CardRecordKind,
  DailyLog,
  HomeworkStatus,
  Student,
} from '../types.js'

const WEEKDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function weekdayOf(dateStr: string) {
  const d = new Date(dateStr + 'T12:00:00')
  return WEEKDAY[d.getDay()]
}

export function createStudentsRouter(pipelineDeps: PipelineDeps) {
  const router = Router()
  router.use(requireAuth)

  router.get('/kpis', (req: AuthRequest, res) => {
    const allowed = allowedClassesOf(req.user!)
    const className = typeof req.query.className === 'string' ? req.query.className : undefined
    if (className && !canAccessStudent(req.user!, className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权查看该班级' },
      })
    }
    res.json({ ok: true, data: store.computeKpis(allowed, className) })
  })

  router.get('/meta/classes', (req: AuthRequest, res) => {
    const allowed = allowedClassesOf(req.user!)
    res.json({ ok: true, data: store.listClassNames(allowed) })
  })

  router.get('/students', (req: AuthRequest, res) => {
    const allowed = allowedClassesOf(req.user!)
    const q = typeof req.query.q === 'string' ? req.query.q : undefined
    const className =
      typeof req.query.className === 'string' ? req.query.className : undefined
    const status =
      typeof req.query.status === 'string' ? req.query.status : undefined
    const list = store.listStudents({ q, className, status, allowedClasses: allowed })
    res.json({
      ok: true,
      data: list.map((s) => ({
        student: {
          id: s.id,
          name: s.name,
          gender: s.gender,
          age: s.age,
          className: s.className,
          enrollDate: s.enrollDate,
          status: s.status,
          tags: s.tags,
        },
        metrics: s.metrics,
      })),
    })
  })

  router.post('/students', (req: AuthRequest, res) => {
    const body = req.body as Partial<Student>
    if (!body.name?.trim() || !body.className?.trim()) {
      return res.status(400).json({
        ok: false,
        error: { code: 'BAD_REQUEST', message: '姓名、班级必填' },
      })
    }
    if (!canAccessStudent(req.user!, body.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权在该班级建档' },
      })
    }
    const classRow = store.getClassByName(body.className.trim())
    if (!classRow || classRow.status !== 'active') {
      return res.status(400).json({
        ok: false,
        error: { code: 'BAD_REQUEST', message: '请选择已启用的班级（请先在班级管理中创建）' },
      })
    }

    // 暂无学号：未传 id 时自动生成系统编号
    let id = body.id?.trim() || ''
    if (!id) {
      const stamp = new Date()
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '')
      id = `STU${stamp}${String(Date.now()).slice(-5)}`
    }
    if (store.getStudent(id)) {
      return res.status(409).json({
        ok: false,
        error: { code: 'CONFLICT', message: '学号已存在' },
      })
    }

    const student: Student = {
      id,
      name: body.name.trim(),
      gender: body.gender === '女' ? '女' : '男',
      age: Number(body.age) || 0,
      className: body.className.trim(),
      enrollDate: body.enrollDate || new Date().toISOString().slice(0, 10),
      status: body.status || '在读',
      phone: body.phone,
      note: body.note,
      education: body.education,
      major: body.major,
      graduationDate: body.graduationDate,
      leaveClassDate: body.leaveClassDate,
      contractFeedback: body.contractFeedback,
      contracted: body.contracted === '是' || body.contracted === '否' ? body.contracted : '',
      contractDate: body.contractDate,
      notContractReason: body.notContractReason,
      tags: body.tags || [],
      personality: body.personality,
    }
    store.upsertStudent(student)
    res.json({ ok: true, data: student })
  })

  router.get('/students/:id', (req: AuthRequest, res) => {
    const row = store.getStudentRow(req.params.id)
    if (!row) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    const student = store.rowToStudent(row)
    if (!canAccessStudent(req.user!, student.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权查看该学生' },
      })
    }
    res.json({
      ok: true,
      data: {
        student,
        metrics: store.rowToMetrics(row),
        aiProfile: store.getLatestAiProfile(student.id),
        stateEvents: store.listStateEvents(student.id),
      },
    })
  })

  router.patch(
    '/students/:id',
    asyncHandler<AuthRequest>(async (req, res) => {
    const cur = store.getStudent(req.params.id)
    if (!cur) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    if (!canAccessStudent(req.user!, cur.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权编辑该学生' },
      })
    }
    const body = req.body as Partial<Student>

    // 字段清洗：与 POST /students 的归一化规则对齐，防止脏值直接落库
    const ENROLL_STATUSES = ['在读', '请假', '休学', '毕业', '退学']
    const patch: Partial<Student> = {}
    if (body.name !== undefined) {
      const name = String(body.name).trim()
      if (!name) {
        return res.status(400).json({
          ok: false,
          error: { code: 'BAD_REQUEST', message: '姓名不能为空' },
        })
      }
      patch.name = name
    }
    if (body.gender !== undefined) patch.gender = body.gender === '女' ? '女' : '男'
    if (body.age !== undefined) {
      patch.age = Math.max(0, Math.floor(Number(body.age) || 0))
    }
    if (body.className !== undefined) {
      const cn = String(body.className).trim()
      if (!cn) {
        return res.status(400).json({
          ok: false,
          error: { code: 'BAD_REQUEST', message: '班级不能为空' },
        })
      }
      patch.className = cn
    }
    if (body.status !== undefined) {
      patch.status = (ENROLL_STATUSES.includes(body.status)
        ? body.status
        : '在读') as Student['status']
    }
    if (body.contracted !== undefined) {
      patch.contracted = body.contracted === '是' || body.contracted === '否' ? body.contracted : ''
    }
    if (body.tags !== undefined) {
      patch.tags = Array.isArray(body.tags)
        ? body.tags.map((t) => String(t).trim()).filter(Boolean)
        : []
    }
    const trimFields = [
      'enrollDate',
      'phone',
      'note',
      'education',
      'major',
      'graduationDate',
      'leaveClassDate',
      'contractDate',
      'contractFeedback',
      'notContractReason',
    ] as const
    for (const key of trimFields) {
      if (body[key] !== undefined) patch[key] = String(body[key]).trim()
    }
    if (body.personality && typeof body.personality === 'object') {
      patch.personality = body.personality
    }

    if (
      patch.className &&
      patch.className !== cur.className &&
      !canAccessStudent(req.user!, patch.className)
    ) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权调整到该班级' },
      })
    }
    if (patch.className && patch.className !== cur.className) {
      const classRow = store.getClassByName(patch.className)
      if (!classRow || classRow.status !== 'active') {
        return res.status(400).json({
          ok: false,
          error: { code: 'BAD_REQUEST', message: '目标班级不存在或未启用' },
        })
      }
    }
    const next = store.patchStudent(cur.id, patch)
    await refreshStudentPipeline(pipelineDeps, cur.id)
    res.json({ ok: true, data: next })
  }))

  router.get('/students/:id/logs', (req: AuthRequest, res) => {
    const cur = store.getStudent(req.params.id)
    if (!cur) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    if (!canAccessStudent(req.user!, cur.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权查看' },
      })
    }
    const days = Number(req.query.days) || 21
    res.json({ ok: true, data: store.listLogs(cur.id, days) })
  })

  router.put(
    '/students/:id/logs/:date',
    asyncHandler<AuthRequest>(async (req, res) => {
    const cur = store.getStudent(req.params.id)
    if (!cur) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    if (!canAccessStudent(req.user!, cur.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权录入' },
      })
    }

    const date = req.params.date
    const body = req.body as {
      attendance?: Attendance
      durationMin?: number
      homework?: HomeworkStatus
      hwScore?: number | null
      classPerf?: number
      comment?: string
    }

    if (!body.attendance || !body.homework) {
      return res.status(400).json({
        ok: false,
        error: { code: 'BAD_REQUEST', message: '出勤与作业状态必填' },
      })
    }

    const classPerf = Number(body.classPerf) || 0
    const log: DailyLog = {
      studentId: cur.id,
      date,
      weekday: weekdayOf(date),
      attendance: body.attendance,
      durationMin: Number(body.durationMin) || 0,
      homework: body.homework,
      hwScore: body.hwScore ?? null,
      classPerf,
      comment: body.comment || '',
      activity: computeActivity({
        attendance: body.attendance,
        homework: body.homework,
        classPerf,
      }),
    }
    store.upsertLog(log)

    const result = await refreshStudentPipeline(pipelineDeps, cur.id)
    res.json({
      ok: true,
      data: {
        log,
        metrics: result.metrics,
        ai: result.ai,
        aiStatus: result.aiStatus,
      },
    })
  }))

  router.post('/students/:id/analyze', async (req: AuthRequest, res) => {
    const cur = store.getStudent(req.params.id)
    if (!cur) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    if (!canAccessStudent(req.user!, cur.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权分析' },
      })
    }
    try {
      const ai = await runAiForStudent(pipelineDeps, cur.id)
      res.json({ ok: true, data: ai })
    } catch (err) {
      const message = err instanceof Error ? err.message : '分析失败'
      res.status(500).json({
        ok: false,
        error: { code: 'AI_FAILED', message },
      })
    }
  })

  router.get('/students/:id/ai-profiles', (req: AuthRequest, res) => {
    const cur = store.getStudent(req.params.id)
    if (!cur) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    if (!canAccessStudent(req.user!, cur.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权查看' },
      })
    }
    res.json({ ok: true, data: store.listAiProfiles(cur.id) })
  })

  router.get('/students/:id/state-events', (req: AuthRequest, res) => {
    const cur = store.getStudent(req.params.id)
    if (!cur) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    if (!canAccessStudent(req.user!, cur.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权查看' },
      })
    }
    res.json({ ok: true, data: store.listStateEvents(cur.id) })
  })

  router.get('/students/:id/card-records', (req: AuthRequest, res) => {
    const cur = store.getStudent(req.params.id)
    if (!cur) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    if (!canAccessStudent(req.user!, cur.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权查看' },
      })
    }
    const kind = req.query.kind as CardRecordKind | undefined
    if (kind && kind !== 'learning' && kind !== 'life') {
      return res.status(400).json({
        ok: false,
        error: { code: 'BAD_REQUEST', message: 'kind 须为 learning 或 life' },
      })
    }
    res.json({ ok: true, data: store.listCardRecords(cur.id, kind) })
  })

  router.post('/students/:id/card-records', (req: AuthRequest, res) => {
    const cur = store.getStudent(req.params.id)
    if (!cur) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    if (!canAccessStudent(req.user!, cur.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权录入' },
      })
    }
    const body = req.body as {
      kind?: CardRecordKind
      recordTime?: string
      location?: string
      participants?: string
      content?: string
    }
    if (!body.kind || (body.kind !== 'learning' && body.kind !== 'life')) {
      return res.status(400).json({
        ok: false,
        error: { code: 'BAD_REQUEST', message: 'kind 须为 learning 或 life' },
      })
    }
    if (!body.recordTime?.trim() || !body.content?.trim()) {
      return res.status(400).json({
        ok: false,
        error: { code: 'BAD_REQUEST', message: '时间与内容必填' },
      })
    }
    const record = store.createCardRecord({
      studentId: cur.id,
      kind: body.kind,
      recordTime: body.recordTime.trim(),
      location: body.location?.trim() || '',
      participants: body.participants?.trim() || '',
      content: body.content.trim(),
      createdBy: req.user!.displayName,
    })
    res.json({ ok: true, data: record })
  })

  router.delete('/students/:id/card-records/:recordId', (req: AuthRequest, res) => {
    const cur = store.getStudent(req.params.id)
    if (!cur) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    if (!canAccessStudent(req.user!, cur.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权删除' },
      })
    }
    const record = store.getCardRecord(Number(req.params.recordId), cur.id)
    if (!record) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '记录不存在' },
      })
    }
    // 仅创建者或管理员可删除（历史记录无 createdBy 时放行）
    const isOwner = !record.createdBy || record.createdBy === req.user!.displayName
    if (req.user!.role !== 'admin' && !isOwner) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '只能删除自己录入的记录' },
      })
    }
    const ok = store.deleteCardRecord(record.id, cur.id)
    if (!ok) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '记录不存在' },
      })
    }
    res.json({ ok: true, data: { deleted: true } })
  })

  router.delete('/students/:id', (req: AuthRequest, res) => {
    const cur = store.getStudent(req.params.id)
    if (!cur) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    if (!canAccessStudent(req.user!, cur.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权删除该学生' },
      })
    }
    const ok = store.deleteStudent(cur.id)
    if (!ok) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '学生不存在' },
      })
    }
    res.json({ ok: true, data: { deleted: true } })
  })

  return router
}
