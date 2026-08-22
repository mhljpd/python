import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { SurveyField } from '../../types.js'
import {
  isFieldVisible,
  isFieldEffectivelyRequired,
  validateSurveyAnswers,
  isSpecialOptionLabel,
  pickVisibleAnswers,
} from './validate.js'

const fields: SurveyField[] = [
  { key: 'name', section: '基本信息', label: '学生姓名', type: 'text', required: true },
  { key: 'phone', section: '基本信息', label: '手机号', type: 'text', required: true },
  { key: 'age', section: '基本信息', label: '年龄', type: 'number' },
  {
    key: 'major',
    section: '教育背景',
    label: '专业方向',
    type: 'radio',
    required: true,
    options: ['计算机/软件工程类', '其他专业'],
  },
  {
    key: 'majorDetail',
    section: '教育背景',
    label: '其他专业具体说明',
    type: 'text',
    required: true,
    visibleWhen: { key: 'major', equals: '其他专业' },
  },
  {
    key: 'employmentStatus',
    section: '工作经历',
    label: '当前就业状态',
    type: 'select',
    required: true,
    options: ['在职', '待业', '在校学生'],
  },
  {
    key: 'idleDuration',
    section: '工作经历',
    label: '待业时长',
    type: 'text',
    required: true,
    visibleWhen: { key: 'employmentStatus', equals: '待业' },
  },
  {
    key: 'creationBase',
    section: 'AIGC 基础',
    label: '是否具备基础',
    type: 'radio',
    required: true,
    options: ['否', '是'],
  },
  {
    key: 'baseTools',
    section: 'AIGC 基础',
    label: '对应类型',
    type: 'checkbox',
    required: true,
    options: ['Photoshop', '其他'],
    visibleWhen: { key: 'creationBase', equals: '是' },
  },
  {
    key: 'recentWork',
    section: '工作经历',
    label: '最近一份工作',
    type: 'textarea',
    visibleWhen: { key: 'employmentStatus', in: ['在职', '待业', '自由职业'] },
  },
]

test('无条件字段始终可见', () => {
  assert.equal(isFieldVisible(fields[0], {}), true)
})

test('条件字段仅在父值匹配时可见', () => {
  const detail = fields.find((f) => f.key === 'majorDetail')!
  assert.equal(isFieldVisible(detail, { major: '计算机/软件工程类' }), false)
  assert.equal(isFieldVisible(detail, { major: '其他专业' }), true)
})

test('条件字段可用 in 匹配多个父值', () => {
  const recent = fields.find((f) => f.key === 'recentWork')!
  assert.equal(isFieldVisible(recent, { employmentStatus: '在职' }), true)
  assert.equal(isFieldVisible(recent, { employmentStatus: '在校学生' }), false)
})

test('隐藏字段即使标了 required 也不视为必填', () => {
  const idle = fields.find((f) => f.key === 'idleDuration')!
  assert.equal(isFieldEffectivelyRequired(idle, { employmentStatus: '在职' }), false)
  assert.equal(isFieldEffectivelyRequired(idle, { employmentStatus: '待业' }), true)
})

test('手机号格式校验', () => {
  const bad = validateSurveyAnswers(fields, {
    name: '张三',
    phone: '123',
    major: '计算机/软件工程类',
    employmentStatus: '在职',
    creationBase: '否',
  })
  assert.ok(bad)
  assert.match(bad!, /手机号/)

  const ok = validateSurveyAnswers(fields, {
    name: '张三',
    phone: '13800138000',
    major: '计算机/软件工程类',
    employmentStatus: '在职',
    creationBase: '否',
  })
  assert.equal(ok, null)
})

test('可见的条件必填未填时失败', () => {
  const err = validateSurveyAnswers(fields, {
    name: '张三',
    phone: '13800138000',
    major: '其他专业',
    employmentStatus: '待业',
    creationBase: '是',
  })
  assert.ok(err)
  assert.match(err!, /其他专业具体说明|待业时长|对应类型/)
})

test('隐藏字段缺失不算错误', () => {
  const err = validateSurveyAnswers(fields, {
    name: '张三',
    phone: '13800138000',
    major: '计算机/软件工程类',
    employmentStatus: '在校学生',
    creationBase: '否',
  })
  assert.equal(err, null)
})

test('仅精确「其他」或含「请填写」才是特殊选项', () => {
  assert.equal(isSpecialOptionLabel('其他'), true)
  assert.equal(isSpecialOptionLabel('是（请填写行业及时长）'), true)
  assert.equal(isSpecialOptionLabel('其他专业'), false)
  assert.equal(isSpecialOptionLabel('其他明确目标'), false)
})

/* ---------- pickVisibleAnswers：入库前仅保留可见字段的值 ---------- */

test('pickVisibleAnswers 保留可见字段的值', () => {
  const out = pickVisibleAnswers(fields, {
    name: '张三',
    phone: '13800138000',
    major: '其他专业',
    majorDetail: '法学',
  })
  assert.deepEqual(out, {
    name: '张三',
    phone: '13800138000',
    major: '其他专业',
    majorDetail: '法学',
  })
})

test('pickVisibleAnswers 丢弃隐藏条件字段的值', () => {
  const out = pickVisibleAnswers(fields, {
    name: '张三',
    phone: '13800138000',
    major: '计算机/软件工程类',
    majorDetail: '不应入库的脏数据',
  })
  assert.equal('majorDetail' in out, false)
})

test('pickVisibleAnswers 丢弃空值', () => {
  const out = pickVisibleAnswers(fields, {
    name: '  ',
    phone: '13800138000',
    major: '计算机/软件工程类',
  })
  assert.equal('name' in out, false)
})

test('pickVisibleAnswers 的 checkbox 保留非空数组、丢弃空数组', () => {
  const base = { creationBase: '是' } as Record<string, unknown>
  const kept = pickVisibleAnswers(fields, { ...base, baseTools: ['Photoshop', '其他'] })
  assert.deepEqual(kept.baseTools, ['Photoshop', '其他'])

  const dropped = pickVisibleAnswers(fields, { ...base, baseTools: [] })
  assert.equal('baseTools' in dropped, false)
})

test('pickVisibleAnswers 保留数字 0', () => {
  const out = pickVisibleAnswers(fields, {
    name: '张三',
    phone: '13800138000',
    major: '计算机/软件工程类',
    age: 0,
  })
  assert.equal(out.age, 0)
})
