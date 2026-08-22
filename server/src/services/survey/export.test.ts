import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { SurveyField, SurveySubmission } from '../../types.js'
import { buildSurveyExportSheet } from './export.js'

const fields: SurveyField[] = [
  { key: 'name', section: '基本信息', label: '学生姓名', type: 'text' },
  { key: 'age', section: '基本信息', label: '年龄', type: 'number' },
  {
    key: 'major',
    section: '教育背景',
    label: '专业方向',
    type: 'radio',
    options: ['设计类', '计算机类'],
  },
  {
    key: 'baseTools',
    section: 'AIGC 基础',
    label: '基础工具',
    type: 'checkbox',
    options: ['Photoshop', '剪辑软件'],
  },
  { key: 'paymentConcern', section: '报名与付费', label: '付费顾虑点', type: 'textarea' },
]

function sub(
  i: number,
  data: Record<string, unknown>,
  overrides: Partial<SurveySubmission> = {},
): SurveySubmission {
  return {
    id: i,
    className: 'AIGC 0811',
    studentName: String(data.name ?? ''),
    data,
    status: 'pending',
    submittedAt: `2026-08-21 10:0${i}:00`,
    ...overrides,
  }
}

test('标题行含班级、导出时间与答卷数', () => {
  const rows = buildSurveyExportSheet(
    [sub(1, { name: '张三' })],
    fields,
    { className: 'AIGC 0811', exportedAt: '2026-08-21 12:00:00' },
  )
  assert.equal(rows[0][0], '班级')
  assert.equal(rows[0][1], 'AIGC 0811')
  assert.equal(rows[0][2], '导出时间')
  assert.equal(rows[0][3], '2026-08-21 12:00:00')
  assert.equal(rows[0][4], '答卷数')
  assert.equal(rows[0][5], 1)
})

test('表头行包含元信息列与全部字段标签（按定义顺序）', () => {
  const rows = buildSurveyExportSheet(
    [sub(1, { name: '张三' })],
    fields,
    { className: 'AIGC 0811', exportedAt: '2026-08-21 12:00:00' },
  )
  assert.deepEqual(rows[1], [
    '序号',
    '学生姓名',
    '班级',
    '提交时间',
    '状态',
    '合并学号',
    '学生姓名',
    '年龄',
    '专业方向',
    '基础工具',
    '付费顾虑点',
  ])
})

test('每份答卷一行：checkbox 以「、」拼接，number 保留数字类型', () => {
  const rows = buildSurveyExportSheet(
    [
      sub(1, {
        name: '张三',
        age: 24,
        major: '设计类',
        baseTools: ['Photoshop', '剪辑软件'],
        paymentConcern: '学费较贵',
      }),
    ],
    fields,
    { className: 'AIGC 0811', exportedAt: '2026-08-21 12:00:00' },
  )
  const row = rows[2]
  assert.equal(row[0], 1)
  assert.equal(row[1], '张三')
  assert.equal(row[2], 'AIGC 0811')
  assert.equal(row[3], '2026-08-21 10:01:00')
  assert.equal(row[4], '待合并')
  assert.equal(row[5], '')
  assert.equal(row[6], '张三')
  assert.equal(row[7], 24)
  assert.equal(row[8], '设计类')
  assert.equal(row[9], 'Photoshop、剪辑软件')
  assert.equal(row[10], '学费较贵')
})

test('缺失字段输出空串而非 undefined', () => {
  const rows = buildSurveyExportSheet(
    [sub(1, { name: '李四' })],
    fields,
    { className: 'AIGC 0811', exportedAt: '2026-08-21 12:00:00' },
  )
  const row = rows[2]
  assert.equal(row[7], '')
  assert.equal(row[8], '')
  assert.equal(row[9], '')
  assert.equal(row[10], '')
  assert.ok(row.every((c) => c !== undefined && c !== null))
})

test('已合并答卷显示状态与学号', () => {
  const rows = buildSurveyExportSheet(
    [
      sub(1, { name: '张三' }, {
        status: 'merged',
        mergedStudentId: 'STU20260821001',
        mergedAt: '2026-08-21 11:00:00',
      }),
    ],
    fields,
    { className: 'AIGC 0811', exportedAt: '2026-08-21 12:00:00' },
  )
  assert.equal(rows[2][4], '已合并')
  assert.equal(rows[2][5], 'STU20260821001')
})

test('多份答卷按传入顺序生成多行', () => {
  const rows = buildSurveyExportSheet(
    [sub(1, { name: '张三' }), sub(2, { name: '李四' }), sub(3, { name: '王五' })],
    fields,
    { className: 'AIGC 0811', exportedAt: '2026-08-21 12:00:00' },
  )
  assert.equal(rows.length, 2 + 3)
  assert.equal(rows[2][1], '张三')
  assert.equal(rows[3][1], '李四')
  assert.equal(rows[4][1], '王五')
  assert.equal(rows[4][0], 3)
})

test('未指定班级时标题行显示全部班级', () => {
  const rows = buildSurveyExportSheet([], fields, { exportedAt: '2026-08-21 12:00:00' })
  assert.equal(rows[0][1], '全部班级')
  assert.equal(rows[0][5], 0)
  assert.equal(rows.length, 2)
})
