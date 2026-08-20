import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { dataApi } from '../api'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { useModalFocus } from '../hooks/useModalFocus'
import { AiSettingsModal } from '../components/AiSettingsModal'
import { BatchAttendanceModal } from '../components/BatchAttendanceModal'
import { ChangePasswordModal } from '../components/ChangePasswordModal'
import { ConfirmModal } from '../components/ConfirmModal'
import { DateField } from '../components/DateField'
import { Portal } from '../components/Portal'
import { ActivityChart } from '../components/ActivityChart'
import { LogoWithText } from '../components/Logo'
import { useTheme } from '../theme/ThemeContext'
import { RadarChart } from '../components/RadarChart'
import { DetailSkeleton, RosterSkeleton } from '../components/Skeleton'
import { StudentBasicFields } from '../components/StudentBasicFields'
import { useToast } from '../components/Toast'
import {
  EMPTY_STUDENT_FORM,
  formToStudentPayload,
  studentToForm,
  type StudentBasicFormValue,
} from '../components/studentForm'
import { ROLE_LABELS } from '../types'
import type {
  CardRecord,
  CardRecordKind,
  DailyLog,
  Kpis,
  Student,
  StudentDetail,
  StudentListItem,
} from '../types'

const STATUS_COLOR: Record<string, string> = {
  在读: 'ok',
  请假: 'warn',
  休学: 'gray',
  毕业: 'accent',
  退学: 'risk',
}
const STATE_COLOR: Record<string, string> = {
  正常: 'ok',
  预警: 'warn',
  流失风险: 'risk',
  已暂停: 'gray',
  已结班: 'gray',
}
const DOT: Record<string, string> = {
  ok: 'var(--teal)',
  warn: 'var(--amber)',
  risk: 'var(--red)',
  gray: 'var(--gray)',
  accent: 'var(--accent)',
}

function attClass(a: string) {
  if (a === '出勤') return 'present'
  if (a === '迟到') return 'late'
  if (a === '请假') return 'leave'
  return 'absent'
}

export function WorkspacePage() {
  const { user, logout } = useAuth()
  const { resolved, toggle } = useTheme()
  const toast = useToast()
  const [kpis, setKpis] = useState<Kpis | null>(null)
  const [list, setList] = useState<StudentListItem[]>([])
  const [classes, setClasses] = useState<string[]>([])
  const [q, setQ] = useState('')
  const [debouncedQ, setDebouncedQ] = useState('')
  const [className, setClassName] = useState('')
  const [status, setStatus] = useState('')
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [detail, setDetail] = useState<StudentDetail | null>(null)
  const [logs, setLogs] = useState<DailyLog[]>([])
  const [tab, setTab] = useState<'archive' | 'daily' | 'portrait' | 'state'>('archive')
  const [busy, setBusy] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showAiSettings, setShowAiSettings] = useState(false)
  const [showChangePassword, setShowChangePassword] = useState(false)
  const [showLog, setShowLog] = useState(false)
  const [showBatch, setShowBatch] = useState(false)
  const [logRange, setLogRange] = useState(21)
  const [learningRecords, setLearningRecords] = useState<CardRecord[]>([])
  const [lifeRecords, setLifeRecords] = useState<CardRecord[]>([])
  const [deleteConfirm, setDeleteConfirm] = useState<StudentDetail | null>(null)
  const [mobileShowDetail, setMobileShowDetail] = useState(false)
  const [drawerWidth, setDrawerWidth] = useState<number | null>(null)
  const draggingRef = useRef(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const [listLoading, setListLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q), 300)
    return () => clearTimeout(timer)
  }, [q])

  useEffect(() => {
    if (!userMenuOpen) return
    function onDocClick(e: MouseEvent) {
      if (!userMenuRef.current) return
      if (!userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setUserMenuOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onEsc)
    }
  }, [userMenuOpen])

  // 抽屉宽度拖拽：Pointer Events + setPointerCapture，保证移出窗口也能收到 move/up
  const onDrawerResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const handle = e.currentTarget
    handle.setPointerCapture(e.pointerId)
    draggingRef.current = true
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    const onMove = (ev: PointerEvent) => {
      if (!draggingRef.current) return
      const w = window.innerWidth - ev.clientX
      setDrawerWidth(Math.max(420, Math.min(960, w)))
    }
    const onUp = () => {
      draggingRef.current = false
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  }

  const loadList = useCallback(async () => {
    setListLoading(true)
    try {
      const [k, items, cls] = await Promise.all([
        dataApi.kpis(className || undefined),
        dataApi.students({ q: debouncedQ, className, status }),
        dataApi.classes(),
      ])
      setKpis(k)
      setList(items)
      setClasses(cls)
      if (!currentId && items[0]) setCurrentId(items[0].student.id)
    } finally {
      setListLoading(false)
    }
  }, [debouncedQ, className, status, currentId])

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true)
    try {
      const [d, l, learning, life] = await Promise.all([
        dataApi.student(id),
        dataApi.logs(id, 21),
        dataApi.cardRecords(id, 'learning'),
        dataApi.cardRecords(id, 'life'),
      ])
      setDetail(d)
      setLogs(l)
      setLearningRecords(learning)
      setLifeRecords(life)
    } finally {
      setDetailLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadList().catch((e) =>
      toast.error(e instanceof ApiError ? e.message : '加载失败'),
    )
  }, [loadList, toast])

  useEffect(() => {
    if (!currentId) return
    void loadDetail(currentId).catch((e) =>
      toast.error(e instanceof ApiError ? e.message : '详情加载失败'),
    )
  }, [currentId, loadDetail, toast])

  const slicedLogs = useMemo(() => logs.slice(-logRange), [logs, logRange])

  async function onAnalyze() {
    if (!currentId) return
    setBusy(true)
    try {
      await dataApi.analyze(currentId)
      await loadDetail(currentId)
      await loadList()
      toast.success('分析完成')
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '分析失败')
    } finally {
      setBusy(false)
    }
  }

  function onDeleteStudent() {
    if (!currentId || !detail) return
    setDeleteConfirm(detail)
  }

  async function confirmDeleteStudent() {
    if (!deleteConfirm) return
    setBusy(true)
    try {
      await dataApi.deleteStudent(deleteConfirm.student.id)
      setCurrentId(null)
      setDetail(null)
      setDeleteConfirm(null)
      await loadList()
      toast.success('学生已删除')
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '删除失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="shell">
      <div className="topbar">
        <div className="brand">
          <LogoWithText size={36} />
        </div>
        <div className="kpi-row">
          <div className="kpi">
            <div className="v">{kpis?.total ?? '—'}</div>
            <div className="l">学生总数</div>
          </div>
          <div className="kpi ok">
            <div className="v">{kpis?.active ?? '—'}</div>
            <div className="l">在读</div>
          </div>
          <div className={`kpi ${(kpis?.warnRisk || 0) > 0 ? 'risk' : ''}`}>
            <div className="v">{kpis?.warnRisk ?? '—'}</div>
            <div className="l">预警 / 流失风险（在读）</div>
          </div>
          <div className={`kpi ${(kpis?.onLeave || 0) > 0 ? 'warn' : ''}`}>
            <div className="v">{kpis?.onLeave ?? '—'}</div>
            <div className="l">请假 / 休学</div>
          </div>
        </div>
        <div className="top-actions">
          {user?.role === 'admin' && (
            <>
              <Link className="btn-ghost" to="/admin/users">
                账号管理
              </Link>
              <Link className="btn-ghost" to="/admin/classes">
                班级管理
              </Link>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowAiSettings(true)}
              >
                分析配置
              </button>
            </>
          )}
          <button className="btn-primary" onClick={() => setShowCreate(true)}>
            新增学生
          </button>
          <button
            className="btn-ghost theme-toggle"
            onClick={toggle}
            aria-label={resolved === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
            title={resolved === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
          >
            {resolved === 'dark' ? '☀️' : '🌙'}
          </button>
          <div className="user-menu-wrap" ref={userMenuRef}>
            <button
              type="button"
              className={`user-avatar-btn ${userMenuOpen ? 'open' : ''}`}
              onClick={() => setUserMenuOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
            >
              <span className="user-avatar">
                {user?.displayName?.charAt(0) || 'U'}
              </span>
              <span className="user-meta">
                <span className="user-name">{user?.displayName}</span>
                <span className="user-sub">
                  {user ? ROLE_LABELS[user.role] : ''}
                </span>
              </span>
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className={userMenuOpen ? 'chevron open' : 'chevron'}>
                <path
                  d="M2.5 4.5L6 8l3.5-3.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
            {userMenuOpen && (
              <div className="user-dropdown" role="menu">
                <div className="user-dropdown-item" role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false)
                    setShowChangePassword(true)
                  }}
                >
                  🔑 修改密码
                </div>
                <div className="user-dropdown-item danger" role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false)
                    logout()
                  }}
                >
                  ⎋ 退出登录
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="workspace">
        <div className="grid-controls">
          <div className="class-chips">
            <button
              type="button"
              className={`chip ${className === '' ? 'active' : ''}`}
              onClick={() => setClassName('')}
            >
              全部
            </button>
            {classes.map((c) => (
              <button
                key={c}
                type="button"
                className={`chip ${className === c ? 'active' : ''}`}
                onClick={() => setClassName(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="grid-controls-right">
            <input
              className="grid-search"
              placeholder="搜索姓名 / 学号"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">全部学籍状态</option>
              {['在读', '请假', '休学', '毕业', '退学'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setShowBatch(true)}
              disabled={classes.length === 0}
              title="按班级批量录入出勤与作业"
            >
              批量考勤
            </button>
          </div>
        </div>
        <div className="roster-count" style={{ padding: '0 4px 10px' }}>
          共 {list.length} 名学生
        </div>
        <div className="student-grid">
          {listLoading ? (
            <RosterSkeleton />
          ) : (
            <>
              {!list.length && <div className="empty">没有匹配的学生</div>}
              {list.map((item) => {
                const s = item.student
                const level = item.metrics?.state.level || '未评估'
                const color = STATE_COLOR[level] || 'gray'
                return (
                  <div
                    key={s.id}
                    className={`student-card ${s.id === currentId ? 'active' : ''}`}
                    onClick={() => {
                      setCurrentId(s.id)
                      setMobileShowDetail(true)
                    }}
                  >
                    <div className="sc-head">
                      <div className="sc-avatar">
                        {s.name[0]}
                        <span className="dot" style={{ background: DOT[color] }} />
                      </div>
                      <div className="sc-title">
                        <div className="sc-name">{s.name}</div>
                        <div className="sc-class">{s.className}</div>
                      </div>
                      <span className={`badge ${STATUS_COLOR[s.status] || 'gray'}`}>
                        {s.status}
                      </span>
                    </div>
                    <div className="sc-body">
                      <div className="sc-meta">
                        <div className="sc-meta-row">
                          <span className="sc-meta-label">学习状态</span>
                          <span className={`sc-state ${color}`}>{level}</span>
                        </div>
                        <div className="sc-meta-row">
                          <span className="sc-meta-label">学号</span>
                          <span className="sc-meta-val mono">{s.id}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </>
          )}
        </div>
      </div>

      {currentId && mobileShowDetail && (
        <div
          className="drawer-backdrop"
          onClick={() => setMobileShowDetail(false)}
        />
      )}
      <div
        className={`detail-drawer ${currentId && mobileShowDetail ? 'open' : ''}`}
        style={
          drawerWidth != null ? ({ '--drawer-w': `${drawerWidth}px` } as React.CSSProperties) : undefined
        }
        aria-hidden={!(currentId && mobileShowDetail)}
      >
        <div
          className="drawer-resize-handle"
          onPointerDown={onDrawerResizeStart}
          title="拖拽调整宽度"
        />
        <div className="detail">
          {detailLoading ? (
            <div className="detail-inner">
              <DetailSkeleton />
            </div>
          ) : !detail ? (
            <div className="empty">选择左侧学生查看档案</div>
          ) : (
            <div className="detail-inner">
              <div className="detail-header">
                <button
                  type="button"
                  className="mobile-back btn-ghost"
                  onClick={() => setMobileShowDetail(false)}
                  aria-label="返回学生列表"
                >
                  ← 返回
                </button>
                <div className="d-avatar">{detail.student.name[0]}</div>
                <div>
                  <div>
                    <span className="d-name">{detail.student.name}</span>
                    <span className="d-id">{detail.student.id}</span>
                  </div>
                  <div className="d-sub">
                    <span className={`badge ${STATUS_COLOR[detail.student.status]}`}>
                      学籍 · {detail.student.status}
                    </span>
                    <span
                      className={`badge ${
                        STATE_COLOR[detail.metrics?.state.level || ''] || 'gray'
                      }`}
                    >
                      学习状态 · {detail.metrics?.state.level || '未评估'}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      {detail.student.className} · {detail.student.gender} ·{' '}
                      {detail.student.age}岁
                    </span>
                  </div>
                </div>
                <div className="d-actions">
                  {user?.role === 'admin' && (
                    <button className="btn-ghost" disabled={busy} onClick={onAnalyze}>
                      {busy ? '分析中…' : '生成分析'}
                    </button>
                  )}
                  <button className="btn-ghost" onClick={() => setShowLog(true)}>
                    录入今日
                  </button>
                  <button
                    className="btn-ghost"
                    style={{ color: 'var(--red)', borderColor: 'var(--red)' }}
                    disabled={busy}
                    onClick={onDeleteStudent}
                  >
                    删除学生
                  </button>
                </div>
              </div>

              <div className="tabs">
                {(
                  [
                    ['archive', '档案'],
                    ['daily', '每日学习'],
                    ['portrait', '成长画像'],
                    ['state', '状态预警'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    className={`tab-btn ${tab === k ? 'active' : ''}`}
                    onClick={() => setTab(k)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === 'archive' && detail && currentId && (
                <ArchiveTab
                  student={detail.student}
                  classes={classes}
                  learningRecords={learningRecords}
                  lifeRecords={lifeRecords}
                  studentId={currentId}
                  onStudentSaved={async () => {
                    if (currentId) {
                      await loadDetail(currentId)
                      await loadList()
                    }
                  }}
                  onRecordsChanged={async () => {
                    if (currentId) await loadDetail(currentId)
                  }}
                />
              )}
              {tab === 'portrait' && <PortraitTab detail={detail} />}
              {tab === 'daily' && (
                <DailyTab
                  logs={slicedLogs}
                  range={logRange}
                  onRange={setLogRange}
                />
              )}
              {tab === 'state' && <StateTab detail={detail} logs={slicedLogs} />}
            </div>
          )}
        </div>
      </div>

      {showCreate && (
        <CreateStudentModal
          classes={classes}
          onClose={() => setShowCreate(false)}
          onCreated={async (id) => {
            setShowCreate(false)
            setCurrentId(id)
            await loadList()
          }}
        />
      )}

      {showAiSettings && (
        <AiSettingsModal onClose={() => setShowAiSettings(false)} />
      )}

      {showChangePassword && (
        <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
      )}

      {showLog && currentId && (
        <LogModal
          studentId={currentId}
          onClose={() => setShowLog(false)}
          onSaved={async () => {
            setShowLog(false)
            await loadDetail(currentId)
            await loadList()
          }}
        />
      )}

      {showBatch && (
        <BatchAttendanceModal
          classes={classes}
          defaultClassName={className}
          onClose={() => setShowBatch(false)}
          onSaved={loadList}
        />
      )}

      {deleteConfirm && (
        <ConfirmModal
          title="确认删除学生"
          message={`即将删除学生「${deleteConfirm.student.name}」。\n同时会删除其每日日志、AI 画像与学籍卡记录，且不可恢复。`}
          confirmText="删除"
          cancelText="取消"
          danger
          onConfirm={confirmDeleteStudent}
          onClose={() => setDeleteConfirm(null)}
        />
      )}
    </div>
  )
}

function InfoTab({
  student,
  classes,
  onSaved,
  onCancel,
}: {
  student: Student
  classes: string[]
  onSaved: () => Promise<void>
  onCancel?: () => void
}) {
  const toast = useToast()
  const [form, setForm] = useState<StudentBasicFormValue>(() =>
    studentToForm(student),
  )
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    setForm(studentToForm(student))
  }, [student])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const payload = formToStudentPayload(form, { includeId: false })
      await dataApi.patchStudent(student.id, payload as Partial<Student>)
      await onSaved()
      toast.success('基本信息已保存')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <StudentBasicFields
        form={form}
        setForm={setForm}
        classes={classes}
        showSystemId
      />
      <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            取消
          </button>
        )}
        <button className="btn-primary" disabled={loading}>
          {loading ? '保存中…' : '保存基本信息'}
        </button>
      </div>
    </form>
  )
}

function StudentInfoView({ student }: { student: Student }) {
  const rows = [
    { label: '系统编号', value: student.id },
    { label: '姓名', value: student.name },
    { label: '性别', value: student.gender },
    { label: '班级', value: student.className },
    { label: '入学日期', value: student.enrollDate || '—' },
    { label: '手机号', value: student.phone || '—' },
    { label: '学历', value: student.education || '—' },
    { label: '专业', value: student.major || '—' },
    { label: '毕业日期', value: student.graduationDate || '—' },
    { label: '是否签订合同', value: student.contracted || '—' },
    { label: '签约日期', value: student.contractDate || '—' },
    { label: '未签约原因', value: student.notContractReason || '—' },
    { label: '签约反馈', value: student.contractFeedback || '—' },
    { label: '离校日期', value: student.leaveClassDate || '—' },
    { label: '备注', value: student.note || '—' },
  ]

  return (
    <div className="student-info-view">
      <div className="student-info-grid">
        {rows.map((r) => (
          <div key={r.label} className="student-info-item">
            <div className="student-info-label">{r.label}</div>
            <div className="student-info-value">{r.value}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function ArchiveTab({
  student,
  classes,
  learningRecords,
  lifeRecords,
  studentId,
  onStudentSaved,
  onRecordsChanged,
}: {
  student: Student
  classes: string[]
  learningRecords: CardRecord[]
  lifeRecords: CardRecord[]
  studentId: string
  onStudentSaved: () => Promise<void>
  onRecordsChanged: () => void | Promise<void>
}) {
  const [editing, setEditing] = useState(false)

  return (
    <div className="archive-tab">
      <section className="card">
        <div className="card-title-row">
          <span className="card-title">学籍信息</span>
          {!editing && (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setEditing(true)}
            >
              编辑档案
            </button>
          )}
        </div>
        {editing ? (
          <InfoTab
            student={student}
            classes={classes}
            onSaved={async () => {
              setEditing(false)
              await onStudentSaved()
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <StudentInfoView student={student} />
        )}
      </section>

      <section className="card">
        <div className="card-title">学习记录</div>
        <CardRecordsTab
          kind="learning"
          studentId={studentId}
          records={learningRecords}
          onChanged={onRecordsChanged}
        />
      </section>

      <section className="card">
        <div className="card-title">沟通记录</div>
        <CardRecordsTab
          kind="life"
          studentId={studentId}
          records={lifeRecords}
          onChanged={onRecordsChanged}
        />
      </section>
    </div>
  )
}

function CardRecordsTab({
  kind,
  studentId,
  records,
  onChanged,
}: {
  kind: CardRecordKind
  studentId: string
  records: CardRecord[]
  onChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({
    recordTime: new Date().toISOString().slice(0, 10),
    location: '',
    participants: '',
    content: '',
  })
  const [loading, setLoading] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<CardRecord | null>(null)
  const addModalRef = useModalFocus<HTMLDivElement>()

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      await dataApi.createCardRecord(studentId, {
        kind,
        recordTime: form.recordTime,
        location: form.location,
        participants: form.participants,
        content: form.content,
      })
      setShowAdd(false)
      setForm({
        recordTime: new Date().toISOString().slice(0, 10),
        location: '',
        participants: '',
        content: '',
      })
      await onChanged()
      toast.success('记录已保存')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setLoading(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await dataApi.deleteCardRecord(studentId, deleteTarget.id)
      setDeleteTarget(null)
      await onChanged()
      toast.success('记录已删除')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  return (
    <>
      <div className="toolbar-row">
        <span className="toolbar-hint">时间 · 地点（班级） · 参与人 · 内容</span>
        <button className="btn-primary" type="button" onClick={() => setShowAdd(true)}>
          新增记录
        </button>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table className="data">
            <thead>
              <tr>
                <th scope="col">时间</th>
                <th scope="col">地点（班级）</th>
                <th scope="col">参与人</th>
                <th scope="col">内容</th>
                <th scope="col" aria-label="操作"></th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="mono">{r.recordTime}</td>
                  <td>{r.location || '—'}</td>
                  <td>{r.participants || '—'}</td>
                  <td>{r.content}</td>
                  <td>
                    <button
                      className="btn-ghost"
                      type="button"
                      aria-label={`删除 ${r.recordTime} 记录`}
                      onClick={() => setDeleteTarget(r)}
                    >
                      删除
                    </button>
                  </td>
                </tr>
              ))}
              {!records.length && (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-3)' }}>
                    暂无记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

      {deleteTarget && (
        <ConfirmModal
          title="确认删除记录"
          message={`即将删除 ${deleteTarget.recordTime} 的${kind === 'learning' ? '学习' : '沟通'}记录，删除后不可恢复。`}
          confirmText="删除"
          cancelText="取消"
          danger
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      {showAdd && (
        <Portal>
          <div
            ref={addModalRef}
            className="modal-backdrop"
            onClick={() => setShowAdd(false)}
          >
            <form
              className="modal"
              onClick={(e) => e.stopPropagation()}
              onSubmit={onAdd}
            >
              <h2>新增记录</h2>
              <div className="grid-2">
                <div className="field">
                  <label>时间 *</label>
                  <DateField
                    value={form.recordTime}
                    onChange={(recordTime) => setForm({ ...form, recordTime })}
                    required
                  />
                </div>
                <div className="field">
                  <label>地点（班级）</label>
                  <input
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                  />
                </div>
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <label>参与人</label>
                  <input
                    value={form.participants}
                    onChange={(e) => setForm({ ...form, participants: e.target.value })}
                  />
                </div>
              </div>
              <div className="field">
                <label>内容 *</label>
                <textarea
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  required
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setShowAdd(false)}>
                  取消
                </button>
                <button className="btn-primary" disabled={loading}>
                  {loading ? '保存中…' : '保存'}
                </button>
              </div>
            </form>
          </div>
        </Portal>
      )}
    </>
  )
}

function PortraitTab({ detail }: { detail: StudentDetail }) {
  const m = detail.metrics
  const ai = detail.aiProfile
  const dims: Array<[string, keyof NonNullable<typeof m>['radar']]> = [
    ['出勤率', 'attendance'],
    ['作业完成度', 'homework'],
    ['课堂参与度', 'participation'],
    ['知识掌握度', 'mastery'],
    ['进步幅度', 'progress'],
  ]

  return (
    <>
      <div className="card portrait-radar-card">
        <div className="card-title">成长画像</div>
        <div className="card-sub">
          综合 {m?.composite ?? '—'} · 出勤25% · 作业25% · 课堂20% · 掌握20% · 进步10%
        </div>
        <div className="portrait-radar-grid">
          {m?.radar ? (
            <RadarChart scores={m.radar} size={240} />
          ) : (
            <div className="portrait-empty">尚未生成雷达数据</div>
          )}
          <div className="radar-legend">
            {dims.map(([label, key]) => (
              <div className="row" key={key}>
                <span className="label">{label}</span>
                <span className="track">
                  <span
                    className="fill"
                    style={{ width: `${m?.radar[key] ?? 0}%` }}
                  />
                </span>
                <span className="num">{m?.radar[key] ?? 0}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">行为摘要</div>
        <div className="card-sub">供教师参考，不作处分依据</div>
        {ai ? (
          <>
            <div className="note-box">{ai.summary}</div>
            <div className="ai-banner">
              {ai.createdAt} · {ai.model} · 置信度 {ai.confidence}
            </div>
          </>
        ) : (
          <div className="note-box">
            尚未生成。请先录入每日学习，再点击「生成分析」。
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">性格 / 沟通</div>
        <div className="card-sub">来自最近一次分析</div>
        <div className="info-item">
          <div className="k">学习者类型</div>
          <div className="v">
            {detail.student.personality?.type || ai?.learnerType || '—'}
          </div>
        </div>
        <div className="info-item" style={{ marginTop: 10 }}>
          <div className="k">沟通建议</div>
          <div className="v">
            {detail.student.personality?.communication ||
              ai?.communicationTips ||
              '—'}
          </div>
        </div>
        <div className="info-item" style={{ marginTop: 10 }}>
          <div className="k">家校建议</div>
          <div className="v">{ai?.parentEngagementAdvice || '—'}</div>
        </div>
      </div>
    </>
  )
}

function DailyTab({
  logs,
  range,
  onRange,
}: {
  logs: DailyLog[]
  range: number
  onRange: (n: number) => void
}) {
  return (
    <>
      <div className="card">
        <div className="card-title" style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>出勤热力概览</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {[7, 14, 21].map((n) => (
              <button
                key={n}
                className="btn-ghost"
                style={{
                  padding: '4px 10px',
                  borderColor: range === n ? 'var(--accent-line)' : undefined,
                  color: range === n ? 'var(--accent)' : undefined,
                }}
                onClick={() => onRange(n)}
              >
                近{n}天
              </button>
            ))}
          </div>
        </div>
        <div className="heatmap">
          {logs.map((l) => (
            <div
              key={l.date}
              className={`hcell ${attClass(l.attendance)}`}
              title={`${l.date} ${l.weekday} · ${l.attendance}`}
            />
          ))}
        </div>
        <div className="heatmap-legend">
          {[
            ['present', '出勤'],
            ['late', '迟到'],
            ['leave', '请假'],
            ['absent', '缺勤'],
          ].map(([cls, label]) => (
            <div key={cls} className="heatmap-legend-item">
              <span className={`hcell ${cls}`} />
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="card-title">活跃度趋势</div>
        <ActivityChart logs={logs} height={120} />
      </div>
      <div className="card">
        <div className="card-title">每日记录明细</div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data">
            <thead>
              <tr>
                <th scope="col">日期</th>
                <th scope="col">星期</th>
                <th scope="col">出勤</th>
                <th scope="col">时长</th>
                <th scope="col">作业</th>
                <th scope="col">得分</th>
                <th scope="col">课堂</th>
                <th scope="col">点评</th>
              </tr>
            </thead>
            <tbody>
              {[...logs].reverse().map((l) => (
                <tr key={l.date}>
                  <td className="mono">{l.date}</td>
                  <td>{l.weekday}</td>
                  <td>{l.attendance}</td>
                  <td className="mono">{l.durationMin ? `${l.durationMin} min` : '—'}</td>
                  <td>{l.homework}</td>
                  <td className="mono">{l.hwScore ?? '—'}</td>
                  <td className="mono">{l.classPerf || '—'}</td>
                  <td>{l.comment}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}

function StateTab({ detail, logs }: { detail: StudentDetail; logs: DailyLog[] }) {
  const alerts = detail.metrics?.alerts || []
  const ai = detail.aiProfile
  const level = detail.metrics?.state.level || '未评估'
  const color = STATE_COLOR[level] || 'gray'

  return (
    <>
      <div className="card">
        <div className="card-title">当前学习状态</div>
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`badge ${color}`} style={{ fontSize: 14, padding: '6px 14px' }}>
            {level}
          </span>
          <div style={{ fontSize: 12.5, color: 'var(--text-2)', lineHeight: 1.6, flex: 1, minWidth: 200 }}>
            {ai?.riskNarrative || '暂无风险解读，可先查看下方预警规则。'}
          </div>
        </div>
        {!!ai?.suggestedActions?.length && (
          <div style={{ marginTop: 14 }}>
            <div className="card-sub" style={{ marginBottom: 8 }}>
              建议动作
            </div>
            <div className="tag-row">
              {ai.suggestedActions.map((a) => (
                <span className="tag ai" key={a}>
                  {a}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">近窗口活跃度</div>
        <div className="card-sub">每日 activity 指数（规则计算）</div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 80 }}>
          {logs.map((l) => (
            <div
              key={l.date}
              title={`${l.date}: ${l.activity}`}
              style={{
                flex: 1,
                height: `${Math.max(4, l.activity)}%`,
                background: 'var(--accent)',
                borderRadius: 3,
                minWidth: 6,
              }}
            />
          ))}
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-title">预警规则检测</div>
          <div className="rule-list">
            {alerts.map((a) => (
              <div className="rule-item" key={a.rule}>
                <div className={`rule-icon ${a.hit ? 'hit' : 'pass'}`}>
                  {a.hit ? '!' : '✓'}
                </div>
                <div className="rule-text">
                  <div className="t">{a.rule}</div>
                  <div className="d">{a.detail}</div>
                </div>
              </div>
            ))}
            {!alerts.length && <div className="note-box">暂无规则结果，请先录入日志。</div>}
          </div>
        </div>
        <div className="card">
          <div className="card-title">状态变更历史</div>
          {detail.stateEvents.length ? (
            <div className="timeline">
              {detail.stateEvents.map((h, i) => (
                <div className="t-item" key={`${h.date}-${i}`}>
                  <div className="t-date">{h.date}</div>
                  <div className="t-text">{h.text}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="note-box">暂无状态变更记录</div>
          )}
        </div>
      </div>
    </>
  )
}

function CreateStudentModal({
  classes,
  onClose,
  onCreated,
}: {
  classes: string[]
  onClose: () => void
  onCreated: (id: string) => Promise<void>
}) {
  const toast = useToast()
  const modalRef = useModalFocus<HTMLDivElement>()
  const [form, setForm] = useState<StudentBasicFormValue>(() =>
    EMPTY_STUDENT_FORM(classes[0] || ''),
  )
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const payload = formToStudentPayload(form)
      const s = await dataApi.createStudent(payload as Partial<Student>)
      toast.success('学生已创建')
      await onCreated(s.id)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '创建失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Portal>
      <div ref={modalRef} className="modal-backdrop" onClick={onClose}>
        <form
          className="modal"
          style={{ width: 'min(640px, 100%)' }}
          onClick={(e) => e.stopPropagation()}
          onSubmit={onSubmit}
        >
          <h2>新增学生</h2>
          <p style={{ margin: '0 0 14px', color: 'var(--text-3)', fontSize: 12.5 }}>
            基本信息按《学生学籍卡》模板采集；班级请下拉选择，系统编号自动生成
          </p>
          <StudentBasicFields form={form} setForm={setForm} classes={classes} />
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              取消
            </button>
            <button className="btn-primary" disabled={loading}>
              {loading ? '保存中…' : '保存'}
            </button>
          </div>
        </form>
      </div>
    </Portal>
  )
}

function LogModal({
  studentId,
  onClose,
  onSaved,
}: {
  studentId: string
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const toast = useToast()
  const modalRef = useModalFocus<HTMLDivElement>()
  const today = new Date().toISOString().slice(0, 10)
  const [form, setForm] = useState({
    date: today,
    attendance: '出勤',
    durationMin: '',
    homework: '已提交',
    hwScore: '',
    classPerf: '',
    comment: '',
  })
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const result = await dataApi.upsertLog(studentId, form.date, {
        attendance: form.attendance,
        durationMin: Number(form.durationMin) || 0,
        homework: form.homework,
        hwScore: form.hwScore === '' ? null : Number(form.hwScore),
        classPerf: Number(form.classPerf) || 0,
        comment: form.comment,
      })
      if (result.aiStatus === 'failed') {
        toast.info('每日学习已保存；AI 画像更新失败，可稍后在画像页重新分析')
      } else {
        toast.success('每日学习已保存')
      }
      await onSaved()
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Portal>
      <div ref={modalRef} className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={onSubmit}>
        <h2>录入每日学习</h2>
        <div className="grid-2">
          <div className="field">
            <label>日期</label>
            <DateField
              value={form.date}
              onChange={(date) => setForm({ ...form, date })}
              required
            />
          </div>
          <div className="field">
            <label>出勤</label>
            <select
              value={form.attendance}
              onChange={(e) => setForm({ ...form, attendance: e.target.value })}
            >
              {['出勤', '迟到', '请假', '缺勤'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>在校时长（分钟）</label>
            <input
              type="number"
              min={0}
              value={form.durationMin}
              onChange={(e) => setForm({ ...form, durationMin: e.target.value })}
            />
          </div>
          <div className="field">
            <label>作业</label>
            <select
              value={form.homework}
              onChange={(e) => setForm({ ...form, homework: e.target.value })}
            >
              {['已提交', '迟交', '缺交'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>作业得分</label>
            <input
              type="number"
              min={0}
              max={100}
              value={form.hwScore}
              onChange={(e) => setForm({ ...form, hwScore: e.target.value })}
            />
          </div>
          <div className="field">
            <label>课堂表现</label>
            <input
              type="number"
              min={0}
              max={100}
              value={form.classPerf}
              onChange={(e) => setForm({ ...form, classPerf: e.target.value })}
            />
          </div>
        </div>
        <div className="field">
          <label>教师点评</label>
          <textarea
            value={form.comment}
            onChange={(e) => setForm({ ...form, comment: e.target.value })}
          />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>
            取消
          </button>
          <button className="btn-primary" disabled={loading}>
            {loading ? '保存中…' : '保存'}
          </button>
        </div>
      </form>
      </div>
    </Portal>
  )
}
