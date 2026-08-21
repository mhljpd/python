import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { surveyApi } from '../api'
import { DateField } from '../components/DateField'
import type { SurveyField, SurveyFormMeta } from '../types'

function HoverSelect({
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
  return (
    <div
      className="class-dropdown survey-select-wrap"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="class-dropdown-trigger survey-select-trigger"
      >
        <span className={value ? '' : 'placeholder'}>
          {value || placeholder}
        </span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          aria-hidden
          className={open ? 'chevron open' : 'chevron'}
        >
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {open && (
        <div className="class-dropdown-panel survey-panel-anim">
          <div
            className={`class-dropdown-item ${!value ? 'selected' : ''}`}
            onClick={() => {
              onChange('')
              setOpen(false)
            }}
          >
            {placeholder}
          </div>
          {options.map((o) => (
            <div
              key={o}
              className={`class-dropdown-item ${value === o ? 'selected' : ''}`}
              onClick={() => {
                onChange(o)
                setOpen(false)
              }}
            >
              {o}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function RadioGroup({
  field,
  value,
  onChange,
}: {
  field: SurveyField
  value: string
  onChange: (v: string) => void
}) {
  // 找到包含"其他"或"请填写"的选项作为可内联输入的选项
  const specialOption = field.options?.find(
    (o) => o.includes('其他') || o.includes('请填写')
  )
  const [otherText, setOtherText] = useState('')

  function isSpecialSelected() {
    if (!specialOption) return false
    // 值以该选项开头（自定义提交时格式为 "选项：内容"）
    return value === specialOption || value.startsWith(`${specialOption.split('（')[0]}：`)
  }

  function commitOther() {
    if (!specialOption || !otherText.trim()) {
      setOtherText('')
      onChange(specialOption || '')
      return
    }
    const base = specialOption.split('（')[0]
    onChange(`${base}：${otherText.trim()}`)
    setOtherText('')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {(field.options || []).map((o) => {
        const selected = isSpecialSelected() ? o === specialOption : value === o
        const showInline = specialOption === o && isSpecialSelected()
        const displayValue =
          showInline && value.includes('：') ? value.split('：').slice(1).join('：') : ''

        return (
          <div key={o} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              <input
                type="radio"
                name={field.key}
                checked={selected}
                onChange={() => {
                  onChange(o)
                  setOtherText('')
                }}
                style={{ width: 16, height: 16 }}
              />
              {o}
            </label>
            {showInline && (
              <div style={{ display: 'flex', gap: 4, flex: 1 }}>
                <input
                  type="text"
                  value={otherText || displayValue}
                  placeholder={o.includes('其他') ? '请说明具体内容' : '请填写'}
                  style={{
                    flex: 1,
                    padding: '4px 8px',
                    border: '1px solid var(--panel-border)',
                    borderRadius: 4,
                    fontSize: 13,
                    background: 'var(--bg-1)',
                    color: 'var(--text-1)',
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      commitOther()
                    }
                  }}
                  onChange={(e) => setOtherText(e.target.value)}
                  onBlur={() => {
                    if (otherText.trim()) commitOther()
                  }}
                />
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={commitOther}
                >
                  确定
                </button>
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
  const specialOption = field.options?.find(
    (o) => o.includes('其他')
  )
  const [otherText, setOtherText] = useState('')

  function toggle(option: string) {
    if (value.includes(option)) {
      const next = value.filter((v) => v !== option && !v.startsWith(`${option.split('（')[0]}：`))
      onChange(next)
      if (option === specialOption) setOtherText('')
    } else {
      onChange([...value, option])
    }
  }

  function commitOther() {
    if (!specialOption || !otherText.trim()) return
    const base = specialOption.split('（')[0]
    const custom = `${base}：${otherText.trim()}`
    const next = value.filter((v) => v !== specialOption)
    next.push(custom)
    onChange(next)
    setOtherText('')
  }

  const hasSpecial = specialOption && (value.includes(specialOption) || value.some(v => v.startsWith(`${specialOption.split('（')[0]}：`)))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {(field.options || []).map((o) => {
        const isChecked = value.includes(o) || value.some(v => v.startsWith(`${o.split('（')[0]}：`))
        return (
          <div key={o} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => toggle(o)}
                style={{ width: 16, height: 16 }}
              />
              {o}
            </label>
            {specialOption === o && hasSpecial && (
              <div style={{ display: 'flex', gap: 4, flex: 1 }}>
                <input
                  type="text"
                  value={otherText}
                  placeholder="请说明具体内容"
                  style={{
                    flex: 1,
                    padding: '4px 8px',
                    border: '1px solid var(--panel-border)',
                    borderRadius: 4,
                    fontSize: 13,
                    background: 'var(--bg-1)',
                    color: 'var(--text-1)',
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      commitOther()
                    }
                  }}
                  onChange={(e) => setOtherText(e.target.value)}
                  onBlur={() => {
                    if (otherText.trim()) commitOther()
                  }}
                />
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '4px 10px', fontSize: 12 }}
                  onClick={commitOther}
                >
                  确定
                </button>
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
  const required = field.required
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
      <HoverSelect
        value={value}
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
    return <DateField value={value} onChange={onChange} />
  }
  if (field.type === 'textarea') {
    return (
      <textarea
        value={value}
        placeholder={field.placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    )
  }
  return (
    <input
      type={field.type}
      value={value}
      placeholder={field.placeholder}
      onChange={(e) => onChange(e.target.value)}
      required={required}
    />
  )
}

export function SurveyPage() {
  const { token = '' } = useParams()
  const [meta, setMeta] = useState<SurveyFormMeta | null>(null)
  const [error, setError] = useState('')
  const [values, setValues] = useState<Record<string, string | string[]>>({})
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  const load = useCallback(async () => {
    try {
      const m = await surveyApi.getForm(token)
      setMeta(m)
      setError('')
      const init: Record<string, string | string[]> = {}
      for (const f of m.fields) init[f.key] = f.type === 'checkbox' ? [] : ''
      setValues(init)
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载问卷失败')
    }
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  const sections = useMemo(() => {
    if (!meta) return []
    const map = new Map<string, SurveyField[]>()
    for (const f of meta.fields) {
      if (!map.has(f.section)) map.set(f.section, [])
      map.get(f.section)!.push(f)
    }
    return Array.from(map.entries())
  }, [meta])

  const setValue = (key: string, v: string | string[]) =>
    setValues((prev) => ({ ...prev, [key]: v }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!meta) return
    for (const f of meta.fields) {
      if (!f.required) continue
      const v = values[f.key]
      if (f.type === 'select' && (!v || v === '')) {
        setError(`请选择「${f.label}」`)
        return
      }
      if (f.type === 'checkbox' && (!Array.isArray(v) || v.length === 0)) {
        setError(`请至少选择一项「${f.label}」`)
        return
      }
      if (f.type === 'radio' && (!v || v === '')) {
        setError(`请选择「${f.label}」`)
        return
      }
      if (f.type === 'textarea' && (!v || v === '')) {
        setError(`请填写「${f.label}」`)
        return
      }
      if (f.type === 'text' && (!v || v === '')) {
        setError(`请填写「${f.label}」`)
        return
      }
      if (f.type === 'number' && (!v || v === '')) {
        setError(`请填写「${f.label}」`)
        return
      }
    }
    setError('')
    setSubmitting(true)
    try {
      const data: Record<string, unknown> = {}
      for (const f of meta.fields) {
        const v = values[f.key]
        if (v === undefined || v === null) continue
        if (f.type === 'checkbox') {
          if (Array.isArray(v) && v.length > 0) data[f.key] = v
        } else if (v !== '') {
          if (f.type === 'number') data[f.key] = Number(v as string)
          else data[f.key] = v
        }
      }
      const res = await surveyApi.submit(token, data)
      setDone(true)
      void res
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交失败，请重试')
    } finally {
      setSubmitting(false)
    }
  }

  if (error) {
    return (
      <div className="auth-page">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <h1>问卷不可用</h1>
          <p>{error}</p>
        </div>
      </div>
    )
  }

  if (!meta) {
    return (
      <div className="auth-page">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <h1>加载中…</h1>
        </div>
      </div>
    )
  }

  if (done) {
    return (
      <div className="auth-page">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <h1>提交成功</h1>
          <p>感谢填写！信息已记录，班主任将用于完善你的专属成长档案。</p>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-page">
      <form
        className="auth-card"
        style={{ width: 'min(720px, 100%)' }}
        onSubmit={onSubmit}
      >
        <h1>{meta.title}</h1>
        <p>班级：{meta.className} · 请认真填写</p>

        {sections.map(([section, fields]) => (
          <fieldset key={section} style={{ border: 'none', margin: '0 0 20px', padding: 0 }}>
            <legend
              style={{
                fontWeight: 700,
                fontSize: 15,
                marginBottom: 12,
                color: 'var(--accent)',
              }}
            >
              {section}
            </legend>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '0 16px',
              }}
            >
              {fields.map((f) => (
                <div className="field" key={f.key}>
                  <label>
                    {f.label}
                    {f.required && <span style={{ color: 'var(--red)' }}> *</span>}
                  </label>
                  <FieldInput
                    field={f}
                    value={values[f.key] ?? ''}
                    onChange={(v) => setValue(f.key, v)}
                  />
                </div>
              ))}
            </div>
          </fieldset>
        ))}

        {error && (
          <p style={{ color: 'var(--red)', fontSize: 13 }}>{error}</p>
        )}

        <button
          type="submit"
          className="btn-primary"
          disabled={submitting}
          style={{ width: '100%', marginTop: 4 }}
        >
          {submitting ? '提交中…' : '提交'}
        </button>
      </form>
    </div>
  )
}