import { createHmac, randomBytes } from 'node:crypto'
import { createRequire } from 'module'
import { Router } from 'express'
import { config } from '../config.js'
import {
  requireAuth,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.js'
import { localYmd } from '../lib/date.js'
import * as store from '../repos/store.js'
import { SURVEY_FIELDS, SURVEY_TITLE } from '../services/survey/definition.js'
import { buildSurveyExportSheet } from '../services/survey/export.js'
import {
  pickVisibleAnswers,
  validateSurveyAnswers,
} from '../services/survey/validate.js'
import { initialLearningStateFromImport } from '../services/rules/engine.js'
import { LEGACY_ENROLLMENT_STATUS, type Student } from '../types.js'

export const surveyRouter = Router()

const SURVEY_SECRET = config.jwtSecret

/** 生成班级名校验签名：HMAC-SHA256(secret, className)。签名防篡改，基于解码后的班级名。 */
export function createClassSign(className: string): string {
  return createHmac('sha256', SURVEY_SECRET).update(className).digest('base64url')
}

/**
 * 校验【班级名 + 签名】是否匹配，失败返回 null。
 * 用于新式链接：`/survey/:className?s=<sign>`
 */
export function resolveClassSign(className: string, sign: string): string | null {
  if (!sign) return null
  return createClassSign(className) === sign ? className : null
}

/** 兼容旧式链接：`/survey/<encClassName>.<sign>`。校验并解出班级名，失败返回 null */
export function resolveClassToken(token: string): string | null {
  const dot = token.lastIndexOf('.')
  if (dot <= 0) return null
  const encClassId = token.slice(0, dot)
  const supposed = token.slice(dot + 1)
  let className: string
  try {
    className = decodeURIComponent(encClassId)
  } catch {
    return null
  }
  if (supposed !== createClassSign(className)) return null
  return className
}

/** 兼容新旧两种解析：优先尝试 query 签名（新式），其次旧式 token 串。任一成功返回班级名，否则 null */
export function resolveClass(classNameFromPath: string, sign = ''): string | null {
  return resolveClassSign(classNameFromPath, sign) ?? resolveClassToken(classNameFromPath)
}

/* ---------- 公开：获取表单定义 ---------- */
surveyRouter.get('/survey/class/:token', (req, res) => {
  const sign = String(req.query.s || '')
  const className = resolveClass(req.params.token, sign)
  if (!className) {
    return res
      .status(400)
      .json({ ok: false, error: { code: 'BAD_REQUEST', message: '问卷链接无效或已失效' } })
  }
  const cls = store.getClassByName(className)
  if (!cls || cls.status !== 'active') {
    return res
      .status(404)
      .json({ ok: false, error: { code: 'NOT_FOUND', message: '班级不存在或已停用' } })
  }
  res.json({ ok: true, data: { className, title: SURVEY_TITLE, fields: SURVEY_FIELDS } })
})

/* ---------- 公开：提交答卷 ---------- */
surveyRouter.post('/survey/submit', (req, res) => {
  const body = req.body as {
    token?: string
    className?: string
    sign?: string
    data?: Record<string, unknown>
  }
  const className = body.className
    ? resolveClass(body.className, String(body.sign || ''))
    : resolveClassToken(String(body.token || ''))
  if (!className) {
    return res
      .status(400)
      .json({ ok: false, error: { code: 'BAD_REQUEST', message: '问卷链接无效或已失效' } })
  }
  const raw = body.data && typeof body.data === 'object' ? body.data : {}
  const validationError = validateSurveyAnswers(SURVEY_FIELDS, raw)
  if (validationError) {
    return res
      .status(400)
      .json({ ok: false, error: { code: 'BAD_REQUEST', message: validationError } })
  }
  const data = pickVisibleAnswers(SURVEY_FIELDS, raw)
  const studentName = String(data['name'] || '').trim()
  const submission = store.createSurveySubmission({
    className,
    studentName,
    data,
  })
  res.json({
    ok: true,
    data: {
      id: submission.id,
      message: '提交成功，感谢填写！',
    },
  })
})

/* ---------- 管理端：生成班级问卷公开链接 ---------- */
surveyRouter.get(
  '/survey/link/:className',
  requireAuth,
  requireRole('admin', 'homeroom'),
  (req: AuthRequest, res) => {
    const className = decodeURIComponent(req.params.className)
    const cls = store.getClassByName(className)
    const ok = req.user!.role === 'admin' || canAccess(req.user!, className)
    if (!cls || cls.status !== 'active' || !ok) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '班级不存在、已停用或无权访问' },
      })
    }
    const sign = createClassSign(className)
    // 前端用「班级名 + 签名」拼接短链接（/survey/:className?s=<sign>）
    res.json({ ok: true, data: { className, sign } })
  },
)

/* ---------- 管理端：获取表单定义（供管理页按字段标签渲染） ---------- */
surveyRouter.get(
  '/survey/definition',
  requireAuth,
  requireRole('admin', 'homeroom', 'instructor'),
  (_req: AuthRequest, res) => {
    res.json({ ok: true, data: { title: SURVEY_TITLE, fields: SURVEY_FIELDS } })
  },
)

/* ---------- 管理端：答卷列表 ---------- */
surveyRouter.get(
  '/survey/submissions',
  requireAuth,
  requireRole('admin', 'homeroom', 'instructor'),
  (req: AuthRequest, res) => {
    const className =
      typeof req.query.className === 'string' ? req.query.className : undefined
    const status =
      typeof req.query.status === 'string'
        ? (req.query.status as 'pending' | 'merged')
        : undefined
    const list = store.listSurveySubmissions({ className, status })
    // 非 admin：只返回自己班级
    const out = req.user!.role === 'admin' ? list : list.filter((s) => canAccess(req.user!, s.className))
    res.json({ ok: true, data: out })
  },
)

/* ---------- 管理端：按班级导出答卷 Excel ---------- */
surveyRouter.get(
  '/survey/export',
  requireAuth,
  requireRole('admin', 'homeroom', 'instructor'),
  (req: AuthRequest, res) => {
    const className =
      typeof req.query.className === 'string' && req.query.className.trim()
        ? req.query.className.trim()
        : undefined
    const list = store.listSurveySubmissions({ className })
    // 非 admin：仅导出自己班级的答卷
    const visible =
      req.user!.role === 'admin' ? list : list.filter((s) => canAccess(req.user!, s.className))
    if (visible.length === 0) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '该范围暂无可导出的答卷' },
      })
    }

    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    const exportedAt = `${localYmd(now)} ${pad(now.getHours())}:${pad(now.getMinutes())}`
    const rows = buildSurveyExportSheet(visible, SURVEY_FIELDS, { className, exportedAt })

    const require_ = createRequire(import.meta.url)
    const XLSX = require_('xlsx')
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet(rows)
    // 列宽：元信息列窄、普通字段 18、长文本 40
    ws['!cols'] = rows[1].map((label, i) => {
      if (i < 6) return { wch: [8, 12, 16, 20, 10, 16][i] }
      const f = SURVEY_FIELDS[i - 6]
      return { wch: f?.type === 'textarea' ? 40 : 18 }
    })
    XLSX.utils.book_append_sheet(wb, ws, '问卷答卷')
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer

    const base = className || '全部班级'
    const filename = `问卷答卷_${base}_${localYmd(now)}.xlsx`
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    )
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="survey.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    )
    res.send(buf)
  },
)

function canAccess(user: NonNullable<AuthRequest['user']>, className: string): boolean {
  if (user.role === 'admin') return true
  return Array.isArray(user.classes) && user.classes.includes(className)
}

/* ---------- 管理端：合并答卷到学籍 ---------- */
surveyRouter.post(
  '/survey/submissions/:id/merge',
  requireAuth,
  requireRole('admin', 'homeroom'),
  (req: AuthRequest, res) => {
    const id = Number(req.params.id)
    const submission = store.getSurveySubmission(id)
    if (!submission) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '答卷不存在' },
      })
    }
    if (!canAccess(req.user!, submission.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权合并该班级答卷' },
      })
    }
    if (submission.status === 'merged') {
      return res.status(400).json({
        ok: false,
        error: { code: 'BAD_REQUEST', message: '该答卷已合并' },
      })
    }

    // 按「手机号 + 班级」匹配学籍学生（手机号为问卷唯一识别依据）
    const phone = String(submission.data['phone'] || '').trim()
    if (!phone) {
      return res.status(400).json({
        ok: false,
        error: { code: 'BAD_REQUEST', message: '答卷缺少手机号，无法合并' },
      })
    }
    let matched = store.getStudentByPhoneAndClass(phone, submission.className)

    // 未匹配到学籍学生时自动建档（写入重叠字段）
    let created = false
    if (!matched) {
      created = true
      const newStudent = buildNewStudent(submission.data, submission.className)
      store.upsertStudent(newStudent)
      const initState = initialLearningStateFromImport({
        contracted: newStudent.contracted,
      })
      store.setStudentState(newStudent.id, initState.level, initState.color)
      matched = store.getStudent(newStudent.id)
    }

    if (!matched) {
      return res.status(500).json({
        ok: false,
        error: { code: 'INTERNAL', message: '学生档案创建失败' },
      })
    }

    // 重叠字段写入学籍档案
    const patch = buildStudentPatch(submission.data, matched)
    store.patchStudent(matched.id, patch)
    // 全量答卷存入学籍 survey_json
    store.saveSurveyToStudent(matched.id, submission.data)
    store.markSurveyMerged(submission.id, matched.id)

    res.json({
      ok: true,
      data: {
        merged: true,
        studentId: matched.id,
        created,
        message: created ? '已新建学生并合并到学籍档案' : '已合并到学籍档案',
      },
    })
  },
)

/* ---------- 管理端：删除答卷 ---------- */
surveyRouter.delete(
  '/survey/submissions/:id',
  requireAuth,
  requireRole('admin', 'homeroom'),
  (req: AuthRequest, res) => {
    const id = Number(req.params.id)
    const submission = store.getSurveySubmission(id)
    if (!submission) {
      return res.status(404).json({
        ok: false,
        error: { code: 'NOT_FOUND', message: '答卷不存在' },
      })
    }
    if (!canAccess(req.user!, submission.className)) {
      return res.status(403).json({
        ok: false,
        error: { code: 'FORBIDDEN', message: '无权删除该班级答卷' },
      })
    }
    store.deleteSurveySubmission(id)
    res.json({ ok: true, data: { deleted: true } })
  },
)

/** 依据表单 overlap 定义，把答卷字段落入学籍档案列 */
function buildStudentPatch(
  data: Record<string, unknown>,
  cur: Student,
): Partial<Student> {
  const patch: Partial<Student> = {}
  for (const f of SURVEY_FIELDS) {
    if (!f.overlap) continue
    const raw = data[f.key]
    if (raw === undefined || raw === null || raw === '') continue
    const val = String(raw)
    switch (f.overlap) {
      case 'name':
        if (val.trim()) patch.name = val.trim()
        break
      case 'gender':
        if (val === '男' || val === '女') patch.gender = val as '男' | '女'
        break
      case 'age': {
        const n = Number(val)
        if (Number.isFinite(n) && n > 0 && n < 120) patch.age = Math.trunc(n)
        break
      }
      case 'phone':
        if (val.trim()) patch.phone = val.trim()
        break
      case 'education':
      case 'major':
      case 'graduationDate':
      case 'note':
        if (val.trim()) patch[f.overlap] = val.trim()
        break
      default:
        break
    }
  }
  return patch
}

/** 未匹配到学籍学生时，依据答卷重叠字段新建学籍档案 */
function buildNewStudent(
  data: Record<string, unknown>,
  className: string,
): Student {
  const str = (k: string) => String(data[k] ?? '').trim()
  const gender = str('gender') === '女' ? '女' : '男'
  const ageNum = Number(data['age'])
  const age = Number.isFinite(ageNum) && ageNum > 0 ? Math.trunc(ageNum) : 0
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const id = `STU${stamp}${String(Date.now()).slice(-5)}`
  return {
    id,
    name: str('name') || '未命名',
    gender,
    age,
    className,
    enrollDate: new Date().toISOString().slice(0, 10),
    status: LEGACY_ENROLLMENT_STATUS,
    phone: str('phone'),
    note: str('note') || str('specialNote') || undefined,
    education: str('education') || undefined,
    major: str('major') || undefined,
    graduationDate: str('graduationDate') || undefined,
    contracted: undefined,
    tags: [],
  }
}