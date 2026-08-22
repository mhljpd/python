import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { surveyApi } from '../api'
import { DateField } from '../components/DateField'
import type { SurveyField, SurveyFormMeta } from '../types'

/** H5 自定义下拉：点击展开，悬停/点选有丝滑过渡 */
function H5Select({
  value,
  options,
  placeholder = '请选择',
  onChange,
}: {
  value: string
  options: string[]
  placeholder?: string
  onChange: (v: string) => void
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const items = useMemo(
    () => [{ value: '', label: placeholder }, ...options.map((o) => ({ value: o, label: o }))],
    [options, placeholder],
  )

  return (
    <div className={`h5-select-wrap ${open ? 'open' : ''}`} ref={wrapRef}>
      <button
        type="button"
        className={`h5-select-trigger ${value ? '' : 'is-placeholder'}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{value || placeholder}</span>
        <svg
          className={`h5-select-chevron ${open ? 'open' : ''}`}
          width="14"
          height="14"
          viewBox="0 0 12 12"
          aria-hidden
        >
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {open && (
        <ul className="h5-select-panel" role="listbox">
          {items.map((item) => {
            const selected = value === item.value
            return (
              <li key={item.label + item.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  className={`h5-select-option ${selected ? 'selected' : ''}`}
                  onClick={() => {
                    onChange(item.value)
                    setOpen(false)
                  }}
                >
                  <span className="h5-select-option-label">{item.label}</span>
                  <span className={`h5-select-check ${selected ? 'show' : ''}`} aria-hidden>
                    ✓
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** 「是（请填写…）」类选项：仅用括号前的短前缀拼自定义值，避免误切「单位：年」 */
function specialBase(option: string) {
  return option.split('（')[0]
}

function specialPrefix(option: string) {
  return `${specialBase(option)}：`
}

function isSpecialOptionLabel(option: string) {
  return option === '其他' || option.includes('请填写')
}

function isSpecialValue(value: string, specialOption: string) {
  return value === specialOption || value.startsWith(specialPrefix(specialOption))
}

function parseSpecialExtra(value: string, specialOption: string) {
  const prefix = specialPrefix(specialOption)
  if (value.startsWith(prefix)) return value.slice(prefix.length)
  return ''
}

function parentMatches(
  values: Record<string, string | string[]>,
  when: NonNullable<SurveyField['visibleWhen']>,
) {
  const raw = values[when.key]
  const parent = Array.isArray(raw) ? '' : String(raw ?? '')
  if (when.equals !== undefined) return parent === when.equals
  if (when.in) return when.in.includes(parent)
  return true
}

function isFieldVisible(
  field: SurveyField,
  values: Record<string, string | string[]>,
) {
  if (!field.visibleWhen) return true
  return parentMatches(values, field.visibleWhen)
}

function isFieldEffectivelyRequired(
  field: SurveyField,
  values: Record<string, string | string[]>,
) {
  return !!field.required && isFieldVisible(field, values)
}

const CN_MOBILE = /^1\d{10}$/

function RadioGroup({
  field,
  value,
  onChange,
}: {
  field: SurveyField
  value: string
  onChange: (v: string) => void
}) {
  const specialOption = field.options?.find(isSpecialOptionLabel)

  return (
    <div className="h5-option-list">
      {(field.options || []).map((o) => {
        const isSpecial = specialOption === o
        const selected = specialOption && isSpecialValue(value, specialOption)
          ? isSpecial
          : value === o
        const showExtra = isSpecial && !!specialOption && isSpecialValue(value, specialOption)
        const extra = specialOption ? parseSpecialExtra(value, specialOption) : ''

        return (
          <div key={o} className="h5-option-block">
            <label className={`h5-option ${selected ? 'selected' : ''}`}>
              <input
                type="radio"
                name={field.key}
                checked={selected}
                onChange={() => onChange(o)}
              />
              <span>{o}</span>
            </label>
            {showExtra && specialOption && (
              <div className="h5-other-box">
                <input
                  type="text"
                  className="h5-input"
                  value={extra}
                  placeholder={
                    o.includes('其他')
                      ? '请说明具体内容'
                      : '请填写行业及时长，单位：年'
                  }
                  onChange={(e) => {
                    const t = e.target.value
                    onChange(t.trim() ? `${specialPrefix(specialOption)}${t}` : specialOption)
                  }}
                />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function CheckboxGroup({
  field,
  value,
  onChange,
}: {
  field: SurveyField
  value: string[]
  onChange: (v: string[]) => void
}) {
  const specialOption = field.options?.find(isSpecialOptionLabel)

  function toggle(option: string) {
    const base = specialBase(option)
    const prefix = specialPrefix(option)
    const related = (v: string) => v === option || v.startsWith(prefix) || v === base
    if (value.some(related)) {
      onChange(value.filter((v) => !related(v)))
    } else {
      onChange([...value, option])
    }
  }

  const hasSpecial =
    !!specialOption &&
    value.some((v) => isSpecialValue(v, specialOption) || v === specialOption)

  const extra =
    specialOption
      ? value.map((v) => parseSpecialExtra(v, specialOption)).find(Boolean) || ''
      : ''

  return (
    <div className="h5-option-list">
      {(field.options || []).map((o) => {
        const isSpecial = specialOption === o
        const isChecked = isSpecial
          ? hasSpecial
          : value.includes(o)
        return (
          <div key={o} className="h5-option-block">
            <label className={`h5-option ${isChecked ? 'selected' : ''}`}>
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggle(o)}
              />
              <span>{o}</span>
            </label>
            {isSpecial && hasSpecial && specialOption && (
              <div className="h5-other-box">
                <input
                  type="text"
                  className="h5-input"
                  value={extra}
                  placeholder="请说明具体内容"
                  onChange={(e) => {
                    const t = e.target.value
                    const next = value.filter(
                      (v) =>
                        v !== specialOption &&
                        !v.startsWith(specialPrefix(specialOption)),
                    )
                    next.push(
                      t.trim()
                        ? `${specialPrefix(specialOption)}${t}`
                        : specialOption,
                    )
                    onChange(next)
                  }}
                />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: SurveyField
  value: string | string[]
  onChange: (v: string | string[]) => void
}) {
  if (field.type === 'checkbox') {
    return (
      <CheckboxGroup
        field={field}
        value={Array.isArray(value) ? value : []}
        onChange={(arr) => onChange(arr)}
      />
    )
  }
  if (field.type === 'select') {
    return (
      <H5Select
        value={typeof value === 'string' ? value : ''}
        options={field.options || []}
        onChange={onChange}
      />
    )
  }
  if (field.type === 'radio') {
    return (
      <RadioGroup
        field={field}
        value={String(value)}
        onChange={(v) => onChange(v)}
      />
    )
  }
  if (field.type === 'date') {
    return (
      <DateField
        value={typeof value === 'string' ? value : ''}
        onChange={(v) => onChange(v)}
      />
    )
  }
  if (field.type === 'textarea') {
    return (
      <textarea
        className="h5-input"
        rows={4}
        value={typeof value === 'string' ? value : ''}
        placeholder={field.placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }
  return (
    <input
      className="h5-input"
      type={field.type === 'number' ? 'number' : 'text'}
      inputMode={field.type === 'number' ? 'numeric' : undefined}
      value={typeof value === 'string' ? value : ''}
      placeholder={field.placeholder}
      onChange={(e) => onChange(e.target.value)}
      required={field.required}
    />
  )
}

function SurveyShell({ children }: { children: ReactNode }) {
  return <div className="h5-survey">{children}</div>
}

export function SurveyPage() {
  const params = useParams()
  const [sp] = useSearchParams()
  const classNameOrToken = (params as { token?: string; className?: string }).className ||
    (params as { token?: string }).token || ''
  const sign = sp.get('s') || ''
  const [meta, setMeta] = useState<SurveyFormMeta | null>(null)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [values, setValues] = useState<Record<string, string | string[]>>({})
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  const load = useCallback(async () => {
    try {
      const m = await surveyApi.getForm(classNameOrToken, sign)
      setMeta(m)
      setError('')
      const init: Record<string, string | string[]> = {}
      for (const f of m.fields) init[f.key] = f.type === 'checkbox' ? [] : ''
      setValues(init)
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载问卷失败')
    }
  }, [classNameOrToken, sign])

  useEffect(() => {
    load()
  }, [load])

  const sections = useMemo(() => {
    if (!meta) return []
    const map = new Map<string, SurveyField[]>()
    for (const f of meta.fields) {
      if (!isFieldVisible(f, values)) continue
      if (!map.has(f.section)) map.set(f.section, [])
      map.get(f.section)!.push(f)
    }
    return Array.from(map.entries())
  }, [meta, values])

  const setValue = (key: string, v: string | string[]) =>
    setValues((prev) => {
      const next = { ...prev, [key]: v }
      if (!meta) return next
      // 父字段变化时清空已隐藏的子字段，避免脏数据入库
      for (const f of meta.fields) {
        if (!f.visibleWhen) continue
        if (!isFieldVisible(f, next)) {
          next[f.key] = f.type === 'checkbox' ? [] : ''
        }
      }
      return next
    })

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!meta) return
    for (const f of meta.fields) {
      if (!isFieldEffectivelyRequired(f, values)) continue
      const v = values[f.key]
      if (f.type === 'select' && (!v || v === '')) {
        setFormError(`请选择「${f.label}」`)
        return
      }
      if (f.type === 'checkbox' && (!Array.isArray(v) || v.length === 0)) {
        setFormError(`请至少选择一项「${f.label}」`)
        return
      }
      if (f.type === 'radio' && (!v || v === '')) {
        setFormError(`请选择「${f.label}」`)
        return
      }
      if (
        (f.type === 'textarea' || f.type === 'text' || f.type === 'number') &&
        (!v || v === '')
      ) {
        setFormError(`请填写「${f.label}」`)
        return
      }
    }
    const phone = String(values.phone || '').trim()
    if (phone && !CN_MOBILE.test(phone)) {
      setFormError('请填写正确的11位手机号')
      return
    }
    setFormError('')
    setSubmitting(true)
    try {
      const data: Record<string, unknown> = {}
      for (const f of meta.fields) {
        if (!isFieldVisible(f, values)) continue
        const v = values[f.key]
        if (v === undefined || v === null) continue
        if (f.type === 'checkbox') {
          if (Array.isArray(v) && v.length > 0) data[f.key] = v
        } else if (v !== '') {
          if (f.type === 'number') data[f.key] = Number(v as string)
          else data[f.key] = v
        }
      }
      await surveyApi.submit(classNameOrToken, sign, data)
      setDone(true)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '提交失败，请重试')
    } finally {
      setSubmitting(false)
    }
  }

  if (error) {
    return (
      <SurveyShell>
        <div className="h5-survey-state">
          <h1>问卷不可用</h1>
          <p>{error}</p>
        </div>
      </SurveyShell>
    )
  }

  if (!meta) {
    return (
      <SurveyShell>
        <div className="h5-survey-state">
          <h1>加载中…</h1>
        </div>
      </SurveyShell>
    )
  }

  if (done) {
    return (
      <SurveyShell>
        <div className="h5-survey-state">
          <div className="h5-survey-ok">✓</div>
          <h1>提交成功</h1>
          <p>感谢填写！信息已记录，班主任将用于完善你的专属成长档案。</p>
        </div>
      </SurveyShell>
    )
  }

  return (
    <SurveyShell>
      <form className="h5-survey-form" onSubmit={onSubmit}>
        <header className="h5-survey-header">
          <h1>{meta.title}</h1>
          <p>班级：{meta.className}</p>
        </header>

        <div className="h5-survey-body">
          {sections.map(([section, fields]) => (
            <section key={section} className="h5-survey-section">
              <h2>{section}</h2>
              {fields.map((f) => (
                <div className="h5-field" key={f.key}>
                  <label>
                    {f.label}
                    {isFieldEffectivelyRequired(f, values) && (
                      <span className="req"> *</span>
                    )}
                  </label>
                  <FieldInput
                    field={f}
                    value={values[f.key] ?? ''}
                    onChange={(v) => setValue(f.key, v)}
                  />
                </div>
              ))}
            </section>
          ))}
        </div>

        {formError && <p className="h5-survey-error">{formError}</p>}

        <div className="h5-survey-footer">
          <button type="submit" className="btn-primary h5-submit" disabled={submitting}>
            {submitting ? '提交中…' : '提交问卷'}
          </button>
        </div>
      </form>
    </SurveyShell>
  )
}
