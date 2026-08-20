import { Router } from 'express'
import { nanoid } from 'nanoid'
import {
  requireAuth,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.js'
import * as store from '../repos/store.js'

export const classesRouter = Router()

/** 下拉用：启用中的班级；教师仅看自己负责的班 */
classesRouter.get('/', requireAuth, (req: AuthRequest, res) => {
  const user = req.user!
  if (user.role === 'admin') {
    return res.json({ ok: true, data: store.listClassNames(null) })
  }
  // 教师：取绑定班级与启用班级的交集；若主数据尚无记录，仍返回绑定列表
  const managed = store.listClassNames(null)
  const bound = user.classes || []
  if (!managed.length) {
    return res.json({ ok: true, data: [...bound].sort() })
  }
  const set = new Set(bound)
  res.json({
    ok: true,
    data: managed.filter((n) => set.has(n)),
  })
})

/** 管理列表：仅 admin */
classesRouter.get(
  '/manage',
  requireAuth,
  requireRole('admin'),
  (_req, res) => {
    res.json({ ok: true, data: store.listClassesManage() })
  },
)

classesRouter.post('/', requireAuth, requireRole('admin'), (req, res) => {
  const name = String((req.body as { name?: string }).name || '').trim()
  if (!name) {
    return res.status(400).json({
      ok: false,
      error: { code: 'BAD_REQUEST', message: '班级名称必填' },
    })
  }
  if (store.getClassByName(name)) {
    return res.status(409).json({
      ok: false,
      error: { code: 'CONFLICT', message: '班级已存在' },
    })
  }
  const id = nanoid()
  store.createClass(id, name)
  res.json({ ok: true, data: store.getClassById(id) })
})

classesRouter.patch('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const body = req.body as { name?: string; status?: 'active' | 'disabled' }
  if (body.name) {
    const other = store.getClassByName(body.name.trim())
    if (other && other.id !== req.params.id) {
      return res.status(409).json({
        ok: false,
        error: { code: 'CONFLICT', message: '班级名称已被占用' },
      })
    }
  }
  const updated = store.updateClass(req.params.id, body)
  if (!updated) {
    return res.status(404).json({
      ok: false,
      error: { code: 'NOT_FOUND', message: '班级不存在' },
    })
  }
  res.json({ ok: true, data: updated })
})

classesRouter.delete('/:id', requireAuth, requireRole('admin'), (req, res) => {
  const result = store.deleteClass(req.params.id)
  if (!result.ok) {
    return res.status(400).json({
      ok: false,
      error: { code: 'BAD_REQUEST', message: result.reason || '删除失败' },
    })
  }
  res.json({ ok: true, data: { deleted: true } })
})
