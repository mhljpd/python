import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { UserPublic } from '../types.js'
import { allowedClassesOf, canAccessStudent } from './access.js'

function user(role: UserPublic['role'], classes?: string[]): UserPublic {
  return {
    id: 'u1',
    username: 'user1',
    displayName: '用户一',
    role,
    classes: classes ?? [],
  }
}

test('admin 可访问全部班级（allowedClassesOf 返回 null）', () => {
  assert.equal(allowedClassesOf(user('admin')), null)
})

test('非 admin 只能访问绑定的班级列表', () => {
  assert.deepEqual(allowedClassesOf(user('homeroom', ['A班'])), ['A班'])
})

test('admin 对任意班级 canAccessStudent 均为 true', () => {
  assert.equal(canAccessStudent(user('admin'), '任意班'), true)
})

test('teacher 仅可访问绑定班级', () => {
  const u = user('homeroom', ['A班', 'B班'])
  assert.equal(canAccessStudent(u, 'A班'), true)
  assert.equal(canAccessStudent(u, 'B班'), true)
  assert.equal(canAccessStudent(u, 'C班'), false)
})

test('classes 未定义时拒绝访问', () => {
  const u = { ...user('homeroom'), classes: undefined as unknown as string[] }
  assert.equal(canAccessStudent(u, 'A班'), false)
})
