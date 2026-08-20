import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { dataApi } from '../api'
import { ApiError } from '../api/client'
import { useModalFocus } from '../hooks/useModalFocus'
import type { Attendance, StudentListItem } from '../types'
import { Portal } from './Portal'
import { DateField } from './DateField'
import { useToast } from './Toast'

const ATTENDANCE_OPTS: Attendance[] = ['出勤', '迟到', '请假', '缺勤']

interface Row {
  id: string
  name: string
  status: string
  checked: boolean
  attendance: Attendance
}

interface Props {
  classes: string[]
  defaultClassName: string
  onClose: () => void
  onSaved: () => void | Promise<void>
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
      items.map((it: StudentListItem) => ({
        id: it.student.id,
        name: it.student.name,
        status: it.student.status,
        // 在读默认勾选；请假/休学等默认跳过
        checked: it.student.status === '在读',
        attendance: '出勤',
      })),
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
            homework: '已提交',
            durationMin: 0,
            hwScore: null,
            classPerf: 0,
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
            <select value={className} onChange={(e) => setClassName(e.target.value)}>
              {classes.length === 0 && <option value="">（无可用班级）</option>}
              {classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="batch-toolbar">
          <span className="roster-count">
            已选 {checkedCount} / {rows?.length ?? 0} 人（在读默认勾选）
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
                  {r.status !== '在读' && <span className="batch-status">{r.status}</span>}
                </label>
                <select
                  value={r.attendance}
                  disabled={!r.checked}
                  onChange={(e) => patchRow(i, { attendance: e.target.value as Attendance })}
                >
                  {ATTENDANCE_OPTS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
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
