import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { dataApi } from '../api'
import { ApiError } from '../api/client'
import { useModalFocus } from '../hooks/useModalFocus'
import type { Attendance, StudentListItem } from '../types'
import { Portal } from './Portal'
import { DateField } from './DateField'
import { DropdownSelect } from './DropdownSelect'
import { useToast } from './Toast'

const ATTENDANCE_OPTS: Attendance[] = ['出勤', '迟到', '请假', '缺勤']

interface Row {
  id: string
  name: string
  level: string
  checked: boolean
  attendance: Attendance
}

interface Props {
  classes: string[]
  defaultClassName: string
  onClose: () => void
  onSaved: () => void | Promise<void>
}

function isActiveLearner(level: string) {
  return level !== '流失' && level !== '毕业'
}

export function BatchAttendanceModal({ classes, defaultClassName, onClose, onSaved }: Props) {
  const toast = useToast()
  const modalRef = useModalFocus<HTMLFormElement>()
  const [className, setClassName] = useState(
    classes.includes(defaultClassName) ? defaultClassName : (classes[0] ?? ''),
  )
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const [rows, setRows] = useState<Row[] | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!className) {
      setRows([])
      return
    }
    setRows(null)
    const items = await dataApi.students({ className })
    setRows(
      items.map((it: StudentListItem) => {
        const level = it.metrics?.state.level || ''
        return {
          id: it.student.id,
          name: it.student.name,
          level,
          checked: isActiveLearner(level),
          attendance: '出勤' as Attendance,
        }
      }),
    )
  }, [className])

  useEffect(() => {
    load().catch((e) =>
      toast.error(e instanceof ApiError ? e.message : '加载学生失败'),
    )
  }, [load, toast])

  const checkedCount = rows?.filter((r) => r.checked).length ?? 0

  function toggleRow(i: number) {
    setRows((rs) => {
      if (!rs) return rs
      const next = [...rs]
      next[i] = { ...next[i], checked: !next[i].checked }
      return next
    })
  }

  function patchRow(i: number, patch: Partial<Row>) {
    setRows((rs) => {
      if (!rs) return rs
      const next = [...rs]
      next[i] = { ...next[i], ...patch }
      return next
    })
  }

  function toggleAll() {
    setRows((rs) => {
      if (!rs) return rs
      const target = checkedCount < rows!.length
      return rs.map((r) => ({ ...r, checked: target }))
    })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!rows) return
    const todo = rows.filter((r) => r.checked)
    if (todo.length === 0) return
    setSaving(true)
    let okCount = 0
    const failed: string[] = []
    try {
      for (const r of todo) {
        try {
          await dataApi.upsertLog(r.id, date, {
            attendance: r.attendance,
            comment: '',
          })
          okCount++
        } catch {
          failed.push(r.name)
        }
      }
      if (failed.length === 0) {
        toast.success(`已保存 ${okCount} 名学生的考勤`)
      } else {
        toast.error(
          `成功 ${okCount} 人，失败 ${failed.length} 人：${failed.slice(0, 5).join('、')}${failed.length > 5 ? '…' : ''}`,
        )
      }
      await onSaved()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Portal>
      <div className="modal-backdrop" onClick={onClose}>
        <form
          ref={modalRef}
          className="modal batch-modal"
          style={{ width: 'min(560px, 100%)' }}
          onClick={(e) => e.stopPropagation()}
          onSubmit={onSubmit}
        >
          <h2>批量考勤</h2>
        <div className="grid-2">
          <div className="field">
            <label>日期 *</label>
            <DateField value={date} onChange={setDate} required />
          </div>
          <div className="field">
            <label>班级 *</label>
            <DropdownSelect
              value={className || ''}
              onChange={(v) => setClassName(v)}
              options={
                classes.length === 0
                  ? [{ value: '', label: '（无可用班级）' }]
                  : classes.map((c) => ({ value: c, label: c }))
              }
              width="100%"
              ariaLabel="班级"
            />
          </div>
        </div>
        <div className="batch-toolbar">
          <span className="roster-count">
            已选 {checkedCount} / {rows?.length ?? 0} 人（流失/毕业默认不选）
          </span>
          <button type="button" className="btn-ghost" onClick={toggleAll} disabled={!rows?.length}>
            {rows && rows.length > 0 && checkedCount === rows.length ? '全不选' : '全选'}
          </button>
        </div>
        <div className="batch-list">
          {rows === null ? (
            <div className="batch-empty">加载学生中…</div>
          ) : rows.length === 0 ? (
            <div className="batch-empty">该班级暂无学生</div>
          ) : (
            rows.map((r, i) => (
              <div key={r.id} className={`batch-row ${r.checked ? '' : 'off'}`}>
                <label className="batch-check">
                  <input
                    type="checkbox"
                    checked={r.checked}
                    onChange={() => toggleRow(i)}
                  />
                  <span className="batch-name">{r.name}</span>
                  {(r.level === '流失' || r.level === '毕业') && (
                    <span className="batch-status">{r.level}</span>
                  )}
                </label>
                <DropdownSelect
                  value={r.attendance}
                  onChange={(v) => patchRow(i, { attendance: v as Attendance })}
                  options={ATTENDANCE_OPTS}
                  disabled={!r.checked}
                  triggerClassName="dropdown-inline"
                  width={86}
                  ariaLabel={`${r.name} 出勤`}
                />
              </div>
            ))
          )}
        </div>
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              取消
            </button>
            <button className="btn-primary" disabled={saving || checkedCount === 0}>
              {saving ? '保存中…' : `保存 ${checkedCount} 人`}
            </button>
          </div>
        </form>
      </div>
    </Portal>
  )
}
