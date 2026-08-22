import type { SurveyField } from '../../types.js'

const CN_MOBILE = /^1\d{10}$/

/** 是否为可展开补充输入的「特殊选项」标签 */
export function isSpecialOptionLabel(option: string): boolean {
  if (option === '其他') return true
  if (option.includes('请填写')) return true
  return false
}

function parentMatches(
  values: Record<string, unknown>,
  when: NonNullable<SurveyField['visibleWhen']>,
): boolean {
  const raw = values[when.key]
  const parent = raw == null ? '' : String(raw)
  if (when.equals !== undefined) return parent === when.equals
  if (when.in) return when.in.includes(parent)
  return true
}

/** 字段在当前答卷下是否应展示 */
export function isFieldVisible(
  field: SurveyField,
  values: Record<string, unknown>,
): boolean {
  if (!field.visibleWhen) return true
  return parentMatches(values, field.visibleWhen)
}

/** 可见且标记 required 的字段才真正必填 */
export function isFieldEffectivelyRequired(
  field: SurveyField,
  values: Record<string, unknown>,
): boolean {
  if (!field.required) return false
  return isFieldVisible(field, values)
}

function isEmpty(field: SurveyField, value: unknown): boolean {
  if (field.type === 'checkbox') {
    return !Array.isArray(value) || value.length === 0
  }
  if (value === undefined || value === null) return true
  if (typeof value === 'string') return value.trim() === ''
  if (typeof value === 'number') return Number.isNaN(value)
  return false
}

/**
 * 校验答卷。通过返回 null，失败返回中文错误信息。
 * 隐藏字段不校验；提交侧应丢弃隐藏字段的值。
 */
export function validateSurveyAnswers(
  fields: SurveyField[],
  data: Record<string, unknown>,
): string | null {
  for (const f of fields) {
    if (!isFieldVisible(f, data)) continue
    if (!isFieldEffectivelyRequired(f, data)) continue
    const v = data[f.key]
    if (isEmpty(f, v)) {
      if (f.type === 'checkbox') return `请至少选择一项「${f.label}」`
      if (f.type === 'select' || f.type === 'radio') return `请选择「${f.label}」`
      return `请填写「${f.label}」`
    }
  }

  const phoneField = fields.find((f) => f.key === 'phone')
  if (phoneField && isFieldVisible(phoneField, data)) {
    const phone = String(data.phone ?? '').trim()
    if (phone && !CN_MOBILE.test(phone)) {
      return '请填写正确的11位手机号'
    }
  }

  return null
}

/** 仅保留当前可见字段的答卷值（用于入库，避免隐藏题脏数据） */
export function pickVisibleAnswers(
  fields: SurveyField[],
  data: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const f of fields) {
    if (!isFieldVisible(f, data)) continue
    if (!(f.key in data)) continue
    const v = data[f.key]
    if (v === undefined || v === null) continue
    if (f.type === 'checkbox') {
      if (Array.isArray(v) && v.length > 0) out[f.key] = v
      continue
    }
    if (typeof v === 'string' && v.trim() === '') continue
    out[f.key] = v
  }
  return out
}
