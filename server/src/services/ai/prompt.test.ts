import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAiProfileResult, parseClassProfileResult } from './prompt.js'

/** 合法的单学生画像返回 */
function validProfile() {
  return {
    summary: '  整体画像  ',
    behaviorTags: ['标签1', ' 标签2 ', ''],
    learnerType: '视觉型学习者',
    communicationTips: '多鼓励',
    parentEngagementAdvice: '定期同步',
    riskNarrative: '出勤稳定',
    suggestedActions: ['动作1', '动作2'],
    confidence: 'high',
    studentCategory: '正常',
    teachingStrategy: '常规教学',
    paymentLevel: '正常',
    paymentReason: '已签约',
    paymentStrategy: '推进续费',
    homeroomStrategy: '对接家长',
    instructorStrategy: '因材施教',
    assistantStrategy: '一对一辅导',
  }
}

test('合法对象解析成功并 trim 字符串、过滤空标签', () => {
  const r = parseAiProfileResult(validProfile())
  assert.equal(r.summary, '整体画像')
  assert.deepEqual(r.behaviorTags, ['标签1', '标签2'])
  assert.equal(r.confidence, 'high')
  assert.equal(r.studentCategory, '正常')
  assert.equal(r.paymentLevel, '正常')
})

test('缺少必填字段时抛错', () => {
  const bad = validProfile() as Record<string, unknown>
  delete bad.paymentReason
  assert.throws(() => parseAiProfileResult(bad), /缺少字段: paymentReason/)
})

test('confidence 非法时抛错', () => {
  assert.throws(
    () => parseAiProfileResult({ ...validProfile(), confidence: 'very-high' }),
    /confidence 非法/,
  )
})

test('studentCategory 非法时抛错', () => {
  assert.throws(
    () => parseAiProfileResult({ ...validProfile(), studentCategory: '优秀' }),
    /studentCategory 非法/,
  )
})

test('paymentLevel 非法时抛错', () => {
  assert.throws(
    () => parseAiProfileResult({ ...validProfile(), paymentLevel: '富裕' }),
    /paymentLevel 非法/,
  )
})

test('behaviorTags 非字符串数组时抛错', () => {
  assert.throws(
    () => parseAiProfileResult({ ...validProfile(), behaviorTags: '标签' }),
    /字段须为字符串数组/,
  )
})

test('非对象输入抛错', () => {
  assert.throws(() => parseAiProfileResult('json 字符串'), /AI 返回非对象/)
  assert.throws(() => parseAiProfileResult(null), /AI 返回非对象/)
})

/* ---------- parseClassProfileResult ---------- */

function classItem(studentId: string, overrides: Record<string, unknown> = {}) {
  return { studentId, ...validProfile(), ...overrides }
}

test('班级结果按 studentId 建立映射', () => {
  const raw = { students: [classItem('s1'), classItem('s2', { confidence: 'low' })] }
  const map = parseClassProfileResult(raw, ['s1', 's2'])
  assert.equal(map.size, 2)
  assert.equal(map.get('s1')!.confidence, 'high')
  assert.equal(map.get('s2')!.confidence, 'low')
})

test('未知 studentId 的条目被跳过', () => {
  const raw = { students: [classItem('s1'), classItem('hacker')] }
  const map = parseClassProfileResult(raw, ['s1'])
  assert.equal(map.size, 1)
  assert.ok(map.has('s1'))
})

test('单个学生字段非法时跳过该生不影响他人', () => {
  const raw = {
    students: [classItem('s1', { paymentLevel: '暴富' }), classItem('s2')],
  }
  const map = parseClassProfileResult(raw, ['s1', 's2'])
  assert.equal(map.size, 1)
  assert.ok(map.has('s2'))
})

test('students 非数组或 raw 非对象时返回空映射', () => {
  assert.equal(parseClassProfileResult({ students: 'x' }, ['s1']).size, 0)
  assert.equal(parseClassProfileResult(null, ['s1']).size, 0)
  assert.equal(parseClassProfileResult(undefined, ['s1']).size, 0)
})

test('空学生列表返回空映射', () => {
  const map = parseClassProfileResult({ students: [] }, [])
  assert.equal(map.size, 0)
})
