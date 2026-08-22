import { afterEach, describe, expect, it, vi } from 'vitest'
import { localYmd } from '../lib/date'
import {
  EMPTY_STUDENT_FORM,
  formToStudentPayload,
  studentToForm,
} from './studentForm'

describe('studentToForm', () => {
  it('可选字段缺省时填充空串/空数组', () => {
    const form = studentToForm({
      id: 's1',
      name: '张三',
      gender: '男',
      className: 'A班',
      enrollDate: '2026-08-01',
    })
    expect(form.phone).toBe('')
    expect(form.note).toBe('')
    expect(form.tags).toEqual([])
  })

  it('contracted 仅接受 是/否，其余归空', () => {
    const base = {
      id: 's1',
      name: '张三',
      gender: '男' as const,
      className: 'A班',
      enrollDate: '2026-08-01',
    }
    expect(studentToForm({ ...base, contracted: '是' }).contracted).toBe('是')
    expect(studentToForm({ ...base, contracted: '否' }).contracted).toBe('否')
    expect(studentToForm({ ...base, contracted: '' }).contracted).toBe('')
    expect(studentToForm({ ...base, contracted: undefined }).contracted).toBe('')
  })
})

describe('formToStudentPayload', () => {
  it('trim 文本并把空串转为 undefined', () => {
    const form = EMPTY_STUDENT_FORM('A班')
    form.name = '  张三  '
    form.phone = '   '
    form.note = '  备注内容  '
    const payload = formToStudentPayload(form)
    expect(payload.name).toBe('张三')
    expect(payload.phone).toBeUndefined()
    expect(payload.note).toBe('备注内容')
  })

  it('默认不携带 id，includeId 且有值时携带', () => {
    const form = EMPTY_STUDENT_FORM('A班')
    form.id = ' 1001 '
    form.name = '张三'
    expect(formToStudentPayload(form)).not.toHaveProperty('id')
    expect(formToStudentPayload(form, { includeId: true })).toMatchObject({ id: '1001' })
    expect(formToStudentPayload({ ...form, id: ' ' }, { includeId: true })).not.toHaveProperty('id')
  })
})

describe('EMPTY_STUDENT_FORM', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('新建表单默认进班时间为本地今天', () => {
    // 东八区凌晨 1 点（UTC 仍为前一天）：toISOString 会得到昨天的日期
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-08-21T01:00:00+08:00'))
    const form = EMPTY_STUDENT_FORM('A班')
    expect(form.enrollDate).toBe(localYmd(new Date()))
    expect(form.enrollDate).toBe('2026-08-21')
  })

  it('班级参数写入 className', () => {
    expect(EMPTY_STUDENT_FORM('B班').className).toBe('B班')
    expect(EMPTY_STUDENT_FORM().className).toBe('')
  })
})
