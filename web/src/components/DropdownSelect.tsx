import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export type DropdownOption<T extends string | number = string> =
  | T
  | { value: T; label: ReactNode }

function toOption<T extends string | number>(o: DropdownOption<T>): {
  value: T
  label: ReactNode
} {
  if (typeof o === 'object') return o
  return { value: o, label: String(o) }
}

/**
 * 自定义下拉：点击/悬停展开丝滑选项列表，替代原生 select。
 * 支持键盘 Esc / 点击外部关闭，placeholder 空态，loading / disabled。
 */
export function DropdownSelect<T extends string | number = string>({
  value,
  onChange,
  options,
  placeholder = '请选择',
  disabled = false,
  loading = false,
  width = 'auto',
  triggerClassName,
  menuClassName,
  ariaLabel,
}: {
  value: T
  onChange: (v: T) => void
  options: DropdownOption<T>[]
  placeholder?: string
  disabled?: boolean
  loading?: boolean
  width?: string | number
  triggerClassName?: string
  menuClassName?: string
  ariaLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  const items = useMemo(() => options.map(toOption), [options])
  const selected = items.find((o) => o.value === value)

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

  return (
    <div
      ref={wrapRef}
      className={`dropdown-select ${open ? 'open' : ''}`}
      style={{ width }}
      onMouseEnter={() => !disabled && !loading && setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className={`dropdown-select-trigger ${triggerClassName ?? ''} ${
          value === null || value === '' || value === undefined ? 'is-placeholder' : ''
        }`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled || loading}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="dropdown-select-value">
          {loading ? '加载中…' : selected ? selected.label : placeholder}
        </span>
        <svg
          className={`dropdown-select-chevron ${open ? 'open' : ''}`}
          width="14"
          height="14"
          viewBox="0 0 12 12"
          aria-hidden
        >
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>
      {open && (
        <ul className={`dropdown-select-menu ${menuClassName ?? ''}`} role="listbox">
          {items.map((o) => {
            const sel = o.value === value
            return (
              <li key={String(o.value)} role="option" aria-selected={sel}>
                <button
                  type="button"
                  className={`dropdown-select-option ${sel ? 'selected' : ''}`}
                  onClick={() => {
                    onChange(o.value)
                    setOpen(false)
                  }}
                >
                  <span className="dropdown-select-option-label">{o.label}</span>
                  <span className={`dropdown-select-check ${sel ? 'show' : ''}`} aria-hidden>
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