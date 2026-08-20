import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { Portal } from './Portal'

const WEEK = ['一', '二', '三', '四', '五', '六', '日']
const MONTHS = [
  '1月',
  '2月',
  '3月',
  '4月',
  '5月',
  '6月',
  '7月',
  '8月',
  '9月',
  '10月',
  '11月',
  '12月',
]

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function toYmd(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function parseYmd(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [y, m, day] = value.split('-').map(Number)
  const d = new Date(y, m - 1, day)
  if (
    d.getFullYear() !== y ||
    d.getMonth() !== m - 1 ||
    d.getDate() !== day
  ) {
    return null
  }
  return d
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

function buildCells(view: Date) {
  const first = startOfMonth(view)
  const offset = (first.getDay() + 6) % 7
  const start = new Date(first)
  start.setDate(first.getDate() - offset)
  const cells: Date[] = []
  for (let i = 0; i < 42; i++) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    cells.push(d)
  }
  return cells
}

function buildYears(view: Date) {
  const startYear = Math.floor(view.getFullYear() / 12) * 12
  const years: number[] = []
  for (let i = 0; i < 12; i++) years.push(startYear + i)
  return years
}

type PickerMode = 'day' | 'month' | 'year'

export function DateField({
  value,
  onChange,
  required,
  disabled,
  placeholder = '选择日期',
}: {
  value: string
  onChange: (next: string) => void
  required?: boolean
  disabled?: boolean
  placeholder?: string
}) {
  const uid = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState({ top: 0, left: 0, width: 280 })
  const selected = parseYmd(value)
  const [view, setView] = useState(() => selected || new Date())
  const [mode, setMode] = useState<PickerMode>('day')

  useEffect(() => {
    if (open) {
      setView(parseYmd(value) || new Date())
      setMode('day')
    }
  }, [open, value])

  useEffect(() => {
    if (!open) return

    function place() {
      const r = btnRef.current?.getBoundingClientRect()
      if (!r) return
      const width = Math.max(280, Math.min(320, r.width))
      let left = r.left
      let top = r.bottom + 6
      if (left + width > window.innerWidth - 8) {
        left = Math.max(8, window.innerWidth - width - 8)
      }
      if (top + 360 > window.innerHeight - 8) {
        top = Math.max(8, r.top - 366)
      }
      setPos({ top, left, width })
    }

    place()
    function onDoc(e: MouseEvent) {
      const t = e.target as Node
      if (wrapRef.current?.contains(t)) return
      const pop = document.getElementById(`date-pop-${uid}`)
      if (pop?.contains(t)) return
      setOpen(false)
    }
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, uid])

  const cells = useMemo(() => buildCells(view), [view])
  const years = useMemo(() => buildYears(view), [view])
  const today = toYmd(new Date())
  const title =
    mode === 'year'
      ? `${years[0]} - ${years[years.length - 1]}`
      : `${view.getFullYear()}年`

  function toggle() {
    if (disabled) return
    setOpen((v) => !v)
  }

  function onTriggerKey(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      toggle()
    }
  }

  function pick(d: Date) {
    onChange(toYmd(d))
    setOpen(false)
  }

  function pickMonth(monthIndex: number) {
    setView(new Date(view.getFullYear(), monthIndex, 1))
    setMode('day')
  }

  function pickYear(year: number) {
    setView(new Date(year, view.getMonth(), 1))
    setMode('month')
  }

  function onTitleClick() {
    if (mode === 'day') setMode('month')
    else if (mode === 'month') setMode('year')
  }

  const pop = open && (
    <Portal>
      <div
        id={`date-pop-${uid}`}
        className="date-pop"
        style={{ top: pos.top, left: pos.left, width: pos.width }}
        role="dialog"
        aria-label="选择日期"
      >
        <div className="date-pop-head">
          <button
            type="button"
            className="date-nav"
            onClick={() => {
              if (mode === 'day' || mode === 'month') {
                setView(new Date(view.getFullYear() - 1, view.getMonth(), 1))
              } else {
                setView(new Date(view.getFullYear() - 12, view.getMonth(), 1))
              }
            }}
          >
            ‹
          </button>
          <button
            type="button"
            className="date-pop-title"
            onClick={onTitleClick}
            title={mode === 'day' ? '选择月份/年份' : '返回'}
          >
            {title}
            {mode === 'day' && (
              <span className="date-pop-subtitle">{view.getMonth() + 1}月</span>
            )}
          </button>
          <button
            type="button"
            className="date-nav"
            onClick={() => {
              if (mode === 'day' || mode === 'month') {
                setView(new Date(view.getFullYear() + 1, view.getMonth(), 1))
              } else {
                setView(new Date(view.getFullYear() + 12, view.getMonth(), 1))
              }
            }}
          >
            ›
          </button>
        </div>

        {mode === 'day' && (
          <>
            <div className="date-week">
              {WEEK.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>
            <div className="date-grid">
              {cells.map((d) => {
                const ymd = toYmd(d)
                const inMonth = d.getMonth() === view.getMonth()
                const isSel = value === ymd
                const isToday = ymd === today
                return (
                  <button
                    key={ymd}
                    type="button"
                    className={[
                      'date-cell',
                      inMonth ? '' : 'muted',
                      isSel ? 'selected' : '',
                      isToday ? 'today' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => pick(d)}
                  >
                    {d.getDate()}
                  </button>
                )
              })}
            </div>
          </>
        )}

        {mode === 'month' && (
          <div className="date-month-grid">
            {MONTHS.map((label, idx) => {
              const isSel = view.getMonth() === idx
              return (
                <button
                  key={label}
                  type="button"
                  className={`date-month-cell ${isSel ? 'selected' : ''}`}
                  onClick={() => pickMonth(idx)}
                >
                  {label}
                </button>
              )
            })}
          </div>
        )}

        {mode === 'year' && (
          <div className="date-year-grid">
            {years.map((year) => {
              const isSel = view.getFullYear() === year
              return (
                <button
                  key={year}
                  type="button"
                  className={`date-year-cell ${isSel ? 'selected' : ''}`}
                  onClick={() => pickYear(year)}
                >
                  {year}
                </button>
              )
            })}
          </div>
        )}

        <div className="date-pop-foot">
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              onChange('')
              setOpen(false)
            }}
          >
            清空
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => pick(new Date())}
          >
            今天
          </button>
        </div>
      </div>
    </Portal>
  )

  return (
    <div className={`date-field ${disabled ? 'disabled' : ''}`} ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className={`date-field-trigger ${!value ? 'placeholder' : ''}`}
        onClick={toggle}
        onKeyDown={onTriggerKey}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <span>{value || placeholder}</span>
        <span className="date-field-icon" aria-hidden>
          ▾
        </span>
      </button>
      <input
        className="date-field-mirror"
        tabIndex={-1}
        value={value}
        onChange={() => undefined}
        required={required}
        disabled={disabled}
        aria-hidden
      />
      {pop}
    </div>
  )
}
