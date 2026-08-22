import type { UserPublic } from '../types.js'

/** teacher 只能访问自己班级；admin 不限 */
export function allowedClassesOf(user: UserPublic): string[] | null {
  if (user.role === 'admin') return null
  return user.classes
}

export function canAccessStudent(user: UserPublic, className: string): boolean {
  if (user.role === 'admin') return true
  return Array.isArray(user.classes) && user.classes.includes(className)
}
