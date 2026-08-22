import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import * as store from '../repos/store.js'
import type { Role, UserPublic } from '../types.js'

// 班级访问控制为纯函数，独立成模块以便脱离数据库副作用进行测试
export { allowedClassesOf, canAccessStudent } from '../lib/access.js'

export type AuthRequest = Request & {
  user?: UserPublic
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: '7d' })
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: '未登录' } })
  }
  try {
    const payload = jwt.verify(header.slice(7), config.jwtSecret) as { sub: string }
    const user = store.getUserPublic(payload.sub)
    if (!user) {
      return res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: '用户不存在' } })
    }
    req.user = user
    next()
  } catch {
    return res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: '登录已失效' } })
  }
}

export function requireRole(...roles: Role[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: '无权限' } })
    }
    next()
  }
}
