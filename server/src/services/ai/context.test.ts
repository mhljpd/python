import { test } from 'node:test'
import assert from 'node:assert/strict'
import type {
  CardRecord,
  DailyLog,
  RuleMetrics,
  StateEvent,
  Student,
} from '../../types.js'
import { buildStudentAiContext } from './context.js'

const student: Student = {
  id: 's1',
  name: '张三',
  gender: '男',
  age: 20,
  className: 'A班',
  enrollDate: '2026-08-01',
  status: '在读',
  phone: '13800138000',
  note: '备注',
  tags: ['认真'],
  contracted: '否',
}

function log(i: number): DailyLog {
  return {
    studentId: 's1',
    date: `2026-08-${String(i).padStart(2, '0')}`,
    weekday: '六',
    attendance: '出勤',
    comment: `点评${i}`,
    activity: 70,
  }
}

function card(i: number, kind: CardRecord['kind'] = 'learning'): CardRecord {
  return {
    id: i,
    studentId: 's1',
    kind,
    recordTime: `2026-08-${String(i).padStart(2, '0')} 10:00`,
    location: '教室',
    participants: '张三',
    content: `记录${i}`,
    createdAt: '2026-08-01T00:00:00Z',
  }
}

const metrics: RuleMetrics = {
  alerts: [
    { rule: '连续3天缺勤', hit: true, detail: '近期出现连续 3 天缺勤记录' },
    { rule: '近3天出勤异常（请假/缺勤）', hit: false, detail: '近3天出勤异常 1 次' },
  ],
  state: { level: '正常', color: 'ok' },
}

const stateHistory: StateEvent[] = [
  { studentId: 's1', date: '2026-08-01', text: '初始化', fromLevel: undefined, toLevel: '正常' },
]

test('日志窗口默认取最近 21 条', () => {
  const ctx = buildStudentAiContext({
    student,
    metrics,
    logs: Array.from({ length: 25 }, (_, i) => log(i + 1)),
    stateHistory: [],
  })
  assert.equal(ctx.recentLogs.length, 21)
  assert.equal(ctx.recentLogs[0].date, '2026-08-05')
  assert.equal(ctx.recentLogs[20].date, '2026-08-25')
})

test('logWindow 覆盖默认窗口并保留最近 N 条', () => {
  const ctx = buildStudentAiContext({
    student,
    metrics,
    logs: Array.from({ length: 5 }, (_, i) => log(i + 1)),
    stateHistory: [],
    logWindow: 3,
  })
  assert.equal(ctx.recentLogs.length, 3)
  assert.equal(ctx.recentLogs[0].comment, '点评3')
})

test('沟通记录最多取前 20 条并映射 kind 标签', () => {
  const ctx = buildStudentAiContext({
    student,
    metrics,
    logs: [],
    stateHistory: [],
    cardRecords: [...Array.from({ length: 21 }, (_, i) => card(i + 1)), card(99, 'life')],
  })
  assert.equal(ctx.cardRecords!.length, 20)
  assert.equal(ctx.cardRecords![0].kind, '学习态度')
})

test('非 learning 的记录映射为「学勤生活」', () => {
  const ctx = buildStudentAiContext({
    student,
    metrics,
    logs: [],
    stateHistory: [],
    cardRecords: [card(1, 'life')],
  })
  assert.equal(ctx.cardRecords![0].kind, '学勤生活')
})

test('alertsHit 仅包含命中规则的名称', () => {
  const ctx = buildStudentAiContext({ student, metrics, logs: [], stateHistory: [] })
  assert.deepEqual(ctx.metrics.alertsHit, ['连续3天缺勤'])
  assert.equal(ctx.metrics.state, '正常')
  assert.equal(ctx.metrics.alertsDetail.length, 2)
})

test('学生上下文仅投影画像所需字段', () => {
  const ctx = buildStudentAiContext({
    student: { ...student, survey: { major: '法学' } },
    metrics,
    logs: [],
    stateHistory,
  })
  assert.deepEqual(Object.keys(ctx.student).sort(), [
    'className',
    'contractFeedback',
    'contracted',
    'education',
    'enrollDate',
    'id',
    'major',
    'name',
    'note',
    'survey',
    'tags',
  ])
  assert.deepEqual(ctx.student.survey, { major: '法学' })
  assert.deepEqual(ctx.stateHistory, [{ date: '2026-08-01', text: '初始化' }])
})

test('无问卷时 survey 为 undefined', () => {
  const ctx = buildStudentAiContext({ student, metrics, logs: [], stateHistory: [] })
  assert.equal(ctx.student.survey, undefined)
})

test('analyzedAt 为 ISO 时间字符串', () => {
  const ctx = buildStudentAiContext({ student, metrics, logs: [], stateHistory: [] })
  assert.match(ctx.analyzedAt, /^\d{4}-\d{2}-\d{2}T/)
})
