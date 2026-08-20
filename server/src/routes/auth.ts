import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { nanoid } from 'nanoid'
import { config } from '../config.js'
import { db } from '../db/index.js'
import { asyncHandler } from '../middleware/asyncHandler.js'
import {
  requireAuth,
  requireRole,
  signToken,
  type AuthRequest,
} from '../middleware/auth.js'
import * as store from '../repos/store.js'
import { roleNeedsClasses, type Role } from '../types.js'

export const authRouter = Router()

/** 公开状态：前端据此决定是否展示「注册首个管理员」入口 */
authRouter.get('/status', (_req, res) => {
  res.json({
    ok: true,
    data: {
      hasUsers: store.countUsers() > 0,
      allowRegister: config.allowRegister,
    },
  })
})

authRouter.post('/register', asyncHandler(async (req, res) => {
  const isFirst = store.countUsers() === 0
  if (!isFirst) {
    return res.status(403).json({
      ok: false,
      error: {
        code: 'REGISTER_DISABLED',
        message: '已关闭公开注册，请联系管理员开号并绑定班级',
      },
    })
  }
  if (!config.allowRegister) {
    return res.status(403).json({
      ok: false,
      error: { code: 'REGISTER_DISABLED', message: '已关闭公开注册，请联系管理员开号' },
    })
  }

  const { username, password, displayName } = req.body as {
    username?: string
    password?: string
    displayName?: string
  }

  if (!username?.trim() || !password || password.length < 6) {
    return res.status(400).json({
      ok: false,
      error: { code: 'BAD_REQUEST', message: '用户名必填，密码至少 6 位' },
    })
  }

  if (store.findUserByUsername(username.trim())) {
    return res.status(409).json({
      ok: false,
      error: { code: 'CONFLICT', message: '用户名已存在' },
    })
  }

  const id = nanoid()
  const passwordHash = await bcrypt.hash(password, 10)

  store.createUser({
    id,
    username: username.trim(),
    passwordHash,
    displayName: displayName?.trim() || username.trim(),
    role: 'admin',
    classes: [],
  })

  const user = store.getUserPublic(id)!
  const token = signToken(id)
  res.json({ ok: true, data: { token, user } })
}))

authRouter.post('/login', asyncHandler(async (req, res) => {
  const { username, password } = req.body as {
    username?: string
    password?: string
  }
  if (!username || !password) {
    return res.status(400).json({
      ok: false,
      error: { code: 'BAD_REQUEST', message: '请输入用户名和密码' },
    })
  }

  const row = store.findUserByUsername(username.trim())
  if (!row || !(await bcrypt.compare(password, row.password_hash))) {
    return res.status(401).json({
      ok: false,
      error: { code: 'INVALID_CREDENTIALS', message: '用户名或密码错误' },
    })
  }

  const user = store.getUserPublic(row.id)!
  const token = signToken(row.id)
  res.json({ ok: true, data: { token, user } })
}))

authRouter.get('/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ ok: true, data: req.user })
})

authRouter.patch(
  '/password',
  requireAuth,
  asyncHandler<AuthRequest>(async (req, res) => {
  const { oldPassword, newPassword } = req.body as {
    oldPassword?: string
    newPassword?: string
  }
  if (!oldPassword || !newPassword || newPassword.length < 6) {
    return res.status(400).json({
      ok: false,
      error: { code: 'BAD_REQUEST', message: '新密码至少 6 位' },
    })
  }
  const row = store.findUserByUsername(req.user!.username)
  if (!row || !(await bcrypt.compare(oldPassword, row.password_hash))) {
    return res.status(400).json({
      ok: false,
      error: { code: 'BAD_REQUEST', message: '原密码不正确' },
    })
  }
  const hash = await bcrypt.hash(newPassword, 10)
  store.updateUserPassword(req.user!.id, hash)
  res.json({ ok: true, data: { ok: true } })
}))

export const usersRouter = Router()

usersRouter.use(requireAuth, requireRole('admin'))

usersRouter.get('/', (_req, res) => {
  res.json({ ok: true, data: store.listUsers() })
})

usersRouter.post('/', async (req, res) => {
  const { username, password, displayName, role, classes } = req.body as {
    username?: string
    password?: string
    displayName?: string
    role?: Role
    classes?: string[]
  }

  if (!username?.trim() || !password || password.length < 6) {
    return res.status(400).json({
      ok: false,
      error: { code: 'BAD_REQUEST', message: '用户名必填，密码至少 6 位' },
    })
  }
  if (store.findUserByUsername(username.trim())) {
    return res.status(409).json({
      ok: false,
      error: { code: 'CONFLICT', message: '用户名已存在' },
    })
  }

  const allowed: Role[] = ['admin', 'homeroom', 'instructor', 'assistant']
  const createdRole: Role =
    role && allowed.includes(role) ? role : 'homeroom'
  const bound = Array.isArray(classes) ? classes.filter(Boolean) : []
  if (roleNeedsClasses(createdRole) && bound.length === 0) {
    return res.status(400).json({
      ok: false,
      error: { code: 'BAD_REQUEST', message: '该角色请至少绑定一个班级' },
    })
  }

  const id = nanoid()
  const passwordHash = await bcrypt.hash(password, 10)
  store.createUser({
    id,
    username: username.trim(),
    passwordHash,
    displayName: displayName?.trim() || username.trim(),
    role: createdRole,
    classes: roleNeedsClasses(createdRole) ? bound : [],
  })

  res.json({ ok: true, data: store.getUserPublic(id) })
})


usersRouter.patch('/:id', (req, res) => {
  const { classes, displayName } = req.body as {
    classes?: string[]
    displayName?: string
  }
  const user = store.getUserPublic(req.params.id)
  if (!user) {
    return res.status(404).json({
      ok: false,
      error: { code: 'NOT_FOUND', message: '用户不存在' },
    })
  }
  if (Array.isArray(classes)) {
    store.setUserClasses(user.id, classes)
  }
  if (displayName?.trim()) {
    db.prepare(
      `UPDATE users SET display_name = ?, updated_at = datetime('now') WHERE id = ?`,
    ).run(displayName.trim(), user.id)
  }
  res.json({ ok: true, data: store.getUserPublic(user.id) })
})
