import { Router } from 'express'
import multer from 'multer'
import { createRequire } from 'module'
import { asyncHandler } from '../middleware/asyncHandler.js'
import {
  allowedClassesOf,
  canAccessStudent,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.js'
import * as store from '../repos/store.js'
import { computeActivity, computeContractRisk, learningStateColor } from '../services/rules/engine.js'
import {
  refreshStudentPipeline,
  runAiForClass,
  runAiForStudent,
  type PipelineDeps,
} from '../services/pipeline.js'
import type {
  Attendance,
  CardRecordKind,
  ClassAnalysisSnapshot,
  DailyLog,
  LearningStateLevel,
  Student,
} from '../types.js'

const WEEKDAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** 批量分析运行注册表：runId -> 取消标记，用于「终止分析」 */
const batchRuns = new Map<string, { cancelled: boolean }>()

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
    const stateLevel =
      typeof req.query.state === 'string' ? req.query.state : undefined
    const list = store.listStudents({ q, className, status, stateLevel, allowedClasses: allowed })
    const anomalies = store.listRecentAttendanceAnomalies(14)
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
        anomalies: anomalies.get(s.id) || [],
        contractRisk: computeContractRisk({
          contracted: s.contracted,
          enrollDate: s.enrollDate,
        }).risk,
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
    // 新生学习状态默认「正常」，可后续手动标记调整
    store.setStudentState(id, '正常', 'ok')
    res.json({ ok: true, data: student })
  })

  // 手动标记学习状态（试听/正常/流失/毕业），不依据出勤或学籍自动判定
  router.patch('/students/:id/learning-state', (req: AuthRequest, res) => {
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
        error: { code: 'FORBIDDEN', message: '无权修改该学生' },
      })
    }
    const level = typeof req.body?.level === 'string' ? req.body.level.trim() : ''
    const ALLOWED = ['试听', '正常', '流失', '毕业']
    if (!ALLOWED.includes(level)) {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'BAD_REQUEST',
          message: `level 须为以下之一：${ALLOWED.join('/')}`,
        },
      })
    }
    const color = learningStateColor(level as LearningStateLevel)
    store.setStudentState(cur.id, level as LearningStateLevel, color)
    store.appendStateEvent({
      studentId: cur.id,
      date: new Date().toISOString().slice(0, 10),
      text: `学习状态手动标记为「${level}」`,
      toLevel: level as LearningStateLevel,
    })
    res.json({ ok: true, data: { level, color } })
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
      comment?: string
    }

    if (!body.attendance) {
      return res.status(400).json({
        ok: false,
        error: { code: 'BAD_REQUEST', message: '出勤状态必填' },
      })
    }

    const log: DailyLog = {
      studentId: cur.id,
      date,
      weekday: weekdayOf(date),
      attendance: body.attendance,
      comment: body.comment || '',
      activity: computeActivity({ attendance: body.attendance }),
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

  // 一键分析：对指定班级（留空则为权限范围内全部）学生批量执行 AI 分析
  router.post('/students/analyze-batch', async (req: AuthRequest, res) => {
    const className =
      typeof req.body?.className === 'string' ? req.body.className.trim() : ''
    const runId =
      typeof req.body?.runId === 'string' && req.body.runId.trim()
        ? req.body.runId.trim()
        : `run_${Date.now()}`
    if (className && !canAccessStudent(req.user!, className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权分析该班级' },
      })
    }
    const allowed = allowedClassesOf(req.user!)
    const list = store.listStudents({
      className: className || undefined,
      allowedClasses: allowed,
    })
    if (!list.length) {
      return res.status(400).json({
        ok: false,
        error: { code: 'BAD_REQUEST', message: '当前范围内没有可分析的学生' },
      })
    }

    // 注册本次运行（单次 LLM 请求原子性强，「终止分析」主要用于前端探测状态）
    const run = { cancelled: false }
    batchRuns.set(runId, run)

    try {
      // 把全班学生数据打包进一次 LLM 请求，一次性输出全部学生画像并生成班级快照
      const snapshot = await runAiForClass(pipelineDeps, list, req.user!.username)

      res.json({
        ok: true,
        data: {
          runId,
          total: snapshot.total,
          succeeded: snapshot.ok,
          failed: snapshot.total - snapshot.ok,
          cancelled: run.cancelled,
          risky: snapshot.riskStudents,
          snapshot,
        },
      })
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: {
          code: 'AI_ERROR',
          message: err instanceof Error ? err.message : String(err),
        },
      })
    } finally {
      batchRuns.delete(runId)
    }
  })

  // 班级分析历史：一键分析结果已入库留档，可按班级回看多次分析
  router.get('/classes/:className/analyses', (req: AuthRequest, res) => {
    const className = req.params.className
    if (!canAccessStudent(req.user!, className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权查看该班级的分析结果' },
      })
    }
    const limit = Math.min(50, Number(req.query.limit ?? 20) || 20)
    res.json({ ok: true, data: store.listClassAnalyses(className, limit) })
  })

  // 终止批量分析
  router.post('/students/analyze-batch/cancel', (req: AuthRequest, res) => {
    const runId =
      typeof req.body?.runId === 'string' ? req.body.runId.trim() : ''
    if (runId && batchRuns.has(runId)) {
      batchRuns.get(runId)!.cancelled = true
    }
    res.json({ ok: true, data: { cancelled: true } })
  })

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
    const page = req.query.page || '1'
    const pageSize = req.query.pageSize || '10'
    res.json({ ok: true, data: store.listCardRecords(cur.id, kind, Number(page), Number(pageSize)) })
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
      recorderType?: string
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
      recorderType: body.recorderType?.trim() || undefined,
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

  // ── 批量导入 ──
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (file.mimetype.includes('spreadsheet') || file.originalname.endsWith('.xlsx') || file.originalname.endsWith('.xls')) {
        cb(null, true)
      } else {
        cb(new Error('仅支持 .xlsx / .xls 文件'))
      }
    },
  })

  router.post('/students/import', requireAuth, upload.single('file'), asyncHandler(async (req: AuthRequest, res) => {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: { code: 'BAD_REQUEST', message: '请上传 Excel 文件' } })
    }

    const require_ = createRequire(import.meta.url)
    const XLSX = require_('xlsx')
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' })
    const ws = wb.Sheets[wb.SheetNames[0]]
    const rows = XLSX.utils.sheet_to_json(ws, { defval: '', header: 1 }) as Array<Array<string | number>>

    if (rows.length < 2) {
      return res.status(400).json({ ok: false, error: { code: 'BAD_REQUEST', message: 'Excel 文件内容为空或格式不正确' } })
    }

    // 从标题行解析班级名
    const titleRow = String(rows[0]?.filter?.(Boolean)?.[0] || '')
    const className = titleRow.replace(/学员名单.*$/, '').trim() || '未命名班级'

    // 校验班级名是否已启用
    const classRow = store.getClassByName(className)
    if (!classRow || classRow.status !== 'active') {
      store.createClass(`CLS${Date.now()}`, className)
    }

    // 列映射：第2行为表头
    const headers = (rows[1] || []) as string[]
    const colMap: Record<string, number> = {}
    const headerLabels: Record<string, string> = {
      '学生姓名': 'name',
      '电话': 'phone',
      '性别': 'gender',
      '毕业时间': 'graduationDate',
      '学历': 'education',
      '专业': 'major',
      '试听进班时间': 'enrollDate',
      '离开班级时间': 'leaveClassDate',
      '特殊备注情况': 'note',
      '签约意向沟通&问题反馈': 'contractFeedback',
      '签约意向沟通＆问题反馈': 'contractFeedback',
      '签约意向沟通': 'contractFeedback',
      '是否签约': 'contracted',
    }
    for (let ci = 0; ci < headers.length; ci++) {
      const label = String(headers[ci]).trim()
      if (headerLabels[label]) {
        colMap[headerLabels[label]] = ci
      }
    }

    // 校验必需表头
    if (colMap.name === undefined) {
      const foundHeaders = headers.map((h) => `"${h}"`).join('、')
      return res.status(400).json({
        ok: false,
        error: {
          code: 'BAD_REQUEST',
          message: `未找到必需表头"学生姓名"。当前表头为：${foundHeaders}。请确保表头名称与模板一致。`,
        },
      })
    }

    function parseDate(raw: string): string {
      if (!raw) return ''
      const m = String(raw).match(/(\d+)\.(\d+)/)
      if (!m) return ''
      const month = m[1].padStart(2, '0')
      const day = m[2].padStart(2, '0')
      return `2026-${month}-${day}`
    }

    const now = new Date().toISOString()
    const stamp = now.slice(0, 10).replace(/-/g, '')
    let imported = 0
    let skipped = 0
    const errors: Array<{ row: number; name: string; error: string }> = []

    for (let ri = 2; ri < rows.length; ri++) {
      const row = rows[ri] || []
      const name = String(row[colMap.name ?? 1] || '').trim()
      if (!name) { skipped++; continue }

      // 去重
      const dup = store.getStudentByNameAndClass(name, className)
      if (dup) { skipped++; continue }

      const id = `STU${stamp}${String(Date.now() + ri).slice(-5)}`

      let phone = ''
      const rawPhone = row[colMap.phone ?? 2]
      if (typeof rawPhone === 'number') phone = String(rawPhone)
      else if (rawPhone) phone = String(rawPhone).trim()

      const gender = String(row[colMap.gender ?? 3] || '男').trim() === '女' ? '女' : '男'

      let graduationDate = ''
      const gradRaw = row[colMap.graduationDate ?? 4]
      if (typeof gradRaw === 'number' && gradRaw > 1900 && gradRaw < 2100) {
        graduationDate = `${Math.floor(gradRaw)}-07-01`
      } else if (gradRaw) {
        graduationDate = parseDate(String(gradRaw))
      }

      const education = String(row[colMap.education ?? 5] || '').trim()
      const major = String(row[colMap.major ?? 6] || '').trim()
      const enrollDate = parseDate(String(row[colMap.enrollDate ?? 7] || ''))

      // 可空字段：表头未识别到时按空值处理，不按固定列序兜底取数
      const readOptional = (field: string): string => {
        const ci = colMap[field]
        return ci === undefined ? '' : String(row[ci] ?? '').trim()
      }
      const leaveClassDate = parseDate(readOptional('leaveClassDate'))
      const noteRaw = readOptional('note')
      const contractFeedback = readOptional('contractFeedback')
      const contractedRaw = readOptional('contracted')

      // 特殊备注情况 → 导入为学生标签
      const tags = noteRaw ? [noteRaw] : []

      // 是否签约可为空：未填写时不强转为「否」
      let contracted: '' | '是' | '否' = ''
      if (contractedRaw === '已签约' || contractedRaw === '是') contracted = '是'
      else if (contractedRaw === '未签约' || contractedRaw === '否') contracted = '否'

      try {
        store.upsertStudent({
          id,
          name,
          gender,
          age: 0,
          phone,
          education,
          major,
          graduationDate,
          className,
          enrollDate: enrollDate || now.slice(0, 10),
          leaveClassDate,
          status: '在读',
          contractFeedback,
          contracted,
          contractDate: '',
          notContractReason: '',
          tags,
          personality: undefined,
        })
        imported++
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        errors.push({ row: ri + 1, name, error: msg })
      }
    }

    res.json({
      ok: true,
      data: {
        className,
        imported,
        skipped,
        errors,
      },
    })
  }))

  return router
}
