import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import * as store from '../repos/store.js'
import type { Role, UserPublic } from '../types.js'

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

/** teacher 只能访问自己班级；admin 不限 */
export function allowedClassesOf(user: UserPublic): string[] | null {
  if (user.role === 'admin') return null
  return user.classes
}

export function canAccessStudent(user: UserPublic, className: string): boolean {
  if (user.role === 'admin') return true
  return Array.isArray(user.classes) && user.classes.includes(className)
}
