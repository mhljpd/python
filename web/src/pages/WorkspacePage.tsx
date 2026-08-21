import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { dataApi } from '../api'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { useModalFocus } from '../hooks/useModalFocus'
import { AiSettingsModal } from '../components/AiSettingsModal'
import { BatchAttendanceModal } from '../components/BatchAttendanceModal'
import { ImportModal } from '../components/ImportModal'
import { ChangePasswordModal } from '../components/ChangePasswordModal'
import { ClassAnalysisPanel } from '../components/ClassAnalysisPanel'
import { ConfirmModal } from '../components/ConfirmModal'
import { DateField } from '../components/DateField'
import { Portal } from '../components/Portal'

import { LogoWithText } from '../components/Logo'
import { useTheme } from '../theme/ThemeContext'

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

const STATE_COLOR: Record<string, string> = {
  正常: 'ok',
  试听: 'ok',
  流失: 'risk',
  毕业: 'accent',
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
  const [selectedClasses, setSelectedClasses] = useState<string[]>([])
  const className = selectedClasses.join(',')
  const [classDropdownOpen, setClassDropdownOpen] = useState(false)
  const classDropdownRef = useRef<HTMLDivElement>(null)
  const [listPage, setListPage] = useState(1)
  const PAGE_SIZE = 100
  const [stateFilter, setStateFilter] = useState('')
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [detail, setDetail] = useState<StudentDetail | null>(null)
  const [logs, setLogs] = useState<DailyLog[]>([])
  const [tab, setTab] = useState<
    'archive' | 'learning' | 'communication' | 'daily' | 'portrait'
  >('archive')
  const [busy, setBusy] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [showAiSettings, setShowAiSettings] = useState(false)
  const [showChangePassword, setShowChangePassword] = useState(false)
  const [showLog, setShowLog] = useState(false)
  const [showBatch, setShowBatch] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [batchAnalyzing, setBatchAnalyzing] = useState(false)
  const [batchConfirm, setBatchConfirm] = useState(false)
  const [batchRunId, setBatchRunId] = useState('')
  const [showClassPanel, setShowClassPanel] = useState(false)
  const [classPanelClass, setClassPanelClass] = useState('')
  const [logRange, setLogRange] = useState(21)
  const bootedRef = useRef(false)
  // 本地今天的日期（YYYY-MM-DD），用于出勤异常仅展示当天及以后
  const todayKey = useMemo(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`
  }, [])
  const [learningRecords, setLearningRecords] = useState<CardRecord[]>([])
  const [lifeRecords, setLifeRecords] = useState<CardRecord[]>([])
  const [learningTotal, setLearningTotal] = useState(0)
  const [lifeTotal, setLifeTotal] = useState(0)
  const [recordPage, setRecordPage] = useState(1)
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

  // 班级多选下拉：点击外部关闭
  useEffect(() => {
    if (!classDropdownOpen) return
    function onDocClick(e: MouseEvent) {
      if (!classDropdownRef.current) return
      if (!classDropdownRef.current.contains(e.target as Node)) {
        setClassDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [classDropdownOpen])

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
        dataApi.students({ q: debouncedQ, className, state: stateFilter }),
        dataApi.classes(),
      ])
      setKpis(k)
      setList(items)
      setClasses(cls)
      // 仅首次加载自动选中第一个学生；此后选中变化不再重载列表（避免列表重建导致滚动复位）
      if (!bootedRef.current && items[0]) {
        setCurrentId(items[0].student.id)
        bootedRef.current = true
      }
    } finally {
      setListLoading(false)
    }
  }, [debouncedQ, className, stateFilter])

  // 筛选条件变化时重置到第 1 页
  useEffect(() => {
    setListPage(1)
  }, [debouncedQ, className, stateFilter])

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true)
    setRecordPage(1)
    try {
      const [d, l, learning, life] = await Promise.all([
        dataApi.student(id),
        dataApi.logs(id, 21),
        dataApi.cardRecords(id, 'learning', 1, 10),
        dataApi.cardRecords(id, 'life', 1, 10),
      ])
      setDetail(d)
      setLogs(l)
      setLearningRecords(learning.records)
      setLearningTotal(learning.total)
      setLifeRecords(life.records)
      setLifeTotal(life.total)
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

  async function loadMoreRecords(kind: 'learning' | 'life') {
    if (!currentId) return
    const page = kind === 'learning' ? recordPage + 1 : recordPage + 1
    setRecordPage(page)
    try {
      const res = await dataApi.cardRecords(currentId, kind, page, 10)
      if (kind === 'learning') {
        setLearningRecords((prev) => [...prev, ...res.records])
      } else {
        setLifeRecords((prev) => [...prev, ...res.records])
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '加载更多失败')
    }
  }

  async function onSetLearningState(id: string, level: string) {
    try {
      await dataApi.setLearningState(id, level)
      if (currentId) await loadDetail(currentId)
      await loadList()
      toast.success(`已标记学习状态：${level}`)
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '标记失败')
    }
  }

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

  async function onBatchAnalyze() {
    if (!list.length) return
    setBatchConfirm(false)
    const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    setBatchRunId(runId)
    setBatchAnalyzing(true)
    try {
      const r = await dataApi.analyzeBatch(className || undefined, runId)
      const parts = []
      if (r.cancelled) {
        parts.push(`已终止：完成 ${r.succeeded}/${r.total}`)
      } else {
        parts.push(`分析完成：成功 ${r.succeeded}/${r.total}`)
        parts.push(r.risky.length ? `发现风险 ${r.risky.length} 人（卡片已标红）` : '未发现风险学生')
      }
      toast.success(parts.join('，'))
      if (!r.cancelled && r.succeeded < r.total) {
        toast.info(`${r.total - r.succeeded} 人未生成画像，可在某生详情中单独重新分析`)
      }
      await loadList()
      if (currentId) await loadDetail(currentId)
      // 具体单班级分析后自动打开「班级分析」面板展示本次结果
      if (selectedClasses.length === 1) {
        setClassPanelClass(selectedClasses[0])
        setShowClassPanel(true)
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '批量分析失败')
    } finally {
      setBatchAnalyzing(false)
      setBatchRunId('')
    }
  }

  async function onCancelBatchAnalyze() {
    // 班级分析改为一次打包全班请求，原子性强，无法中途真正终止；仅作提示防止误解
    toast.info('当前班级分析为一次性打包请求，无法中途终止，请等待完成')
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
          <div
            className={`kpi ${stateFilter === '' ? 'active' : ''}`}
            onClick={() => setStateFilter('')}
            style={{ cursor: 'pointer' }}
          >
            <div className="v">{kpis?.total ?? '—'}</div>
            <div className="l">学生总数</div>
          </div>
          <div
            className={`kpi ${stateFilter === '试听' ? 'active' : ''}`}
            onClick={() => setStateFilter(stateFilter === '试听' ? '' : '试听')}
            style={{ cursor: 'pointer' }}
          >
            <div className="v">{kpis?.trial ?? '—'}</div>
            <div className="l">试听</div>
          </div>
          <div
            className={`kpi ${stateFilter === '正常' ? 'active' : ''}`}
            onClick={() => setStateFilter(stateFilter === '正常' ? '' : '正常')}
            style={{ cursor: 'pointer' }}
          >
            <div className="v">{kpis?.normal ?? '—'}</div>
            <div className="l">正常</div>
          </div>
          <div
            className={`kpi ${(kpis?.risk || 0) > 0 || stateFilter === '流失' ? 'risk' : ''} ${stateFilter === '流失' ? 'active' : ''}`}
            onClick={() => setStateFilter(stateFilter === '流失' ? '' : '流失')}
            style={{ cursor: 'pointer' }}
          >
            <div className="v">{kpis?.risk ?? '—'}</div>
            <div className="l">流失</div>
          </div>
          <div
            className={`kpi ${stateFilter === '毕业' ? 'active' : ''}`}
            onClick={() => setStateFilter(stateFilter === '毕业' ? '' : '毕业')}
            style={{ cursor: 'pointer' }}
          >
            <div className="v">{kpis?.graduated ?? '—'}</div>
            <div className="l">毕业</div>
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
          <div className="class-dropdown" ref={classDropdownRef}>
            <button
              type="button"
              className="class-dropdown-trigger"
              onClick={() => setClassDropdownOpen((v) => !v)}
            >
              {selectedClasses.length === 0
                ? '全部班级'
                : selectedClasses.length === 1
                  ? selectedClasses[0]
                  : `${selectedClasses[0]} +${selectedClasses.length - 1}`}
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className={classDropdownOpen ? 'chevron open' : 'chevron'}>
                <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
            {classDropdownOpen && (
              <div className="class-dropdown-panel">
                <div
                  className={`class-dropdown-item ${selectedClasses.length === 0 ? 'selected' : ''}`}
                  onClick={() => setSelectedClasses([])}
                >
                  全部
                </div>
                {classes.map((c) => (
                  <div
                    key={c}
                    className={`class-dropdown-item ${selectedClasses.includes(c) ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedClasses((prev) =>
                        prev.includes(c)
                          ? prev.filter((x) => x !== c)
                          : [...prev, c],
                      )
                    }}
                  >
                    {c}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="grid-controls-right">
            <input
              className="grid-search"
              placeholder="搜索姓名 / 学号"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
            >
              <option value="">全部学习状态</option>
              {['试听', '正常', '流失', '毕业'].map((s) => (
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
            {user?.role === 'admin' &&
              (batchAnalyzing ? (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={onCancelBatchAnalyze}
                  title="终止当前批量分析与 AI 请求"
                >
                  终止分析
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setBatchConfirm(true)}
                  disabled={list.length === 0}
                  title={className ? `对班级「${className}」全部学生执行 AI 分析` : '对全部学生执行 AI 分析（建议先选择具体班级）'}
                >
                  一键分析
                </button>
              ))}
            {user?.role === 'admin' && selectedClasses.length === 1 && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setClassPanelClass(className)
                  setShowClassPanel(true)
                }}
                title="查看该班级历史的学员分析结果"
              >
                班级分析
              </button>
            )}
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setShowImport(true)}
              title="从 Excel 导入学生"
            >
              导入
            </button>
          </div>
        </div>
        <div className="roster-count" style={{ padding: '0 4px 10px' }}>
          共 {list.length} 名学生{list.length > PAGE_SIZE && ` · 第 ${listPage} / ${Math.ceil(list.length / PAGE_SIZE)} 页`}
        </div>
        <div className="student-grid">
          {listLoading ? (
            <RosterSkeleton />
          ) : (
            <>
              {!list.length && <div className="empty">没有匹配的学生</div>}
              {list.slice((listPage - 1) * PAGE_SIZE, listPage * PAGE_SIZE).map((item) => {
                const s = item.student
                const level = item.metrics?.state.level || '未评估'
                const color = STATE_COLOR[level] || 'gray'
                // 已流失或已毕业的学生不再标记签约流失风险
                const showContractRisk = item.contractRisk === true && level !== '流失' && level !== '毕业'
                const risky = level === '流失' || showContractRisk
                // 出勤异常仅展示当天及以后日期的记录，更早的历史不再展示
                const todayAnomalies = (item.anomalies || []).filter(
                  (a) => a.date >= todayKey,
                )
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
                      <div className={`sc-avatar ${risky ? 'risk' : ''}`}>
                        {s.name[0]}
                        <span className="dot" style={{ background: DOT[color] }} />
                      </div>
                      <div className="sc-title">
                        <div className={`sc-name ${risky ? 'risk' : ''}`}>{s.name}</div>
                        <div className="sc-class">{s.className}</div>
                      </div>
                      <span className={`badge ${color}`}>{level}</span>
                      {showContractRisk && <span className="badge risk">流失风险</span>}
                    </div>
                    <div className="sc-body">
                      <div className="sc-meta">
                        <div className="sc-meta-row">
                          <span className="sc-meta-label">学号</span>
                          <span className="sc-meta-val mono">{s.id}</span>
                        </div>
                      </div>
                      {todayAnomalies.length > 0 && (
                        <div className="sc-attr">
                          <span className="sc-attr-label">出勤</span>
                          {todayAnomalies.map((a) => (
                            <span
                              key={a.date}
                              className={`sc-attr-chip ${a.attendance === '迟到' ? 'late' : 'leave'}`}
                            >
                              {a.date.slice(5)} {a.attendance}
                            </span>
                          ))}
                        </div>
                      )}
                      {s.tags && s.tags.length > 0 && (
                        <div className="sc-tags">
                          {s.tags.map((t) => (
                            <span className="sc-tag" key={t}>{t}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </>
          )}
        </div>
        {list.length > PAGE_SIZE && (
          <div className="pager">
            <button
              className="pager-btn"
              disabled={listPage <= 1}
              onClick={() => setListPage((p) => Math.max(1, p - 1))}
            >
              上一页
            </button>
            <span className="pager-info">
              {listPage} / {Math.ceil(list.length / PAGE_SIZE)}
            </span>
            <button
              className="pager-btn"
              disabled={listPage >= Math.ceil(list.length / PAGE_SIZE)}
              onClick={() => setListPage((p) => Math.min(Math.ceil(list.length / PAGE_SIZE), p + 1))}
            >
              下一页
            </button>
          </div>
        )}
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
                    <label className="state-edit">
                      学习状态
                      <select
                        value={detail.metrics?.state.level || '正常'}
                        onChange={(e) =>
                          onSetLearningState(detail.student.id, e.target.value)
                        }
                      >
                        {['试听', '正常', '流失', '毕业'].map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span style={{ fontSize: 12, color: 'var(--text-3)' }}>
                      {detail.student.className} · {detail.student.gender}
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
                    ['learning', '学习记录'],
                    ['communication', '沟通记录'],
                    ['daily', '每日出勤'],
                    ['portrait', '用户画像'],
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
                  studentId={currentId}
                  onStudentSaved={async () => {
                    if (currentId) {
                      await loadDetail(currentId)
                      await loadList()
                    }
                  }}
                />
              )}
              {tab === 'learning' && detail && currentId && (
                <RecordsPanel
                  kind="learning"
                  title="学习记录"
                  studentId={currentId}
                  records={learningRecords}
                  total={learningTotal}
                  onLoadMore={() => loadMoreRecords('learning')}
                  onChanged={async () => {
                    if (currentId) await loadDetail(currentId)
                  }}
                />
              )}
              {tab === 'communication' && detail && currentId && (
                <RecordsPanel
                  kind="life"
                  title="沟通记录"
                  studentId={currentId}
                  records={lifeRecords}
                  total={lifeTotal}
                  onLoadMore={() => loadMoreRecords('life')}
                  onChanged={async () => {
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

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onImported={loadList}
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

      {batchConfirm && (
        <ConfirmModal
          title="确认一键分析"
          message={`将对${className ? `班级「${className}」` : '全部班级'}的 ${list.length} 名学生执行 AI 分析。\n一次性打包全班数据请求大模型，输出全班学生画像，耗时随人数增加。`}
          confirmText="开始分析"
          cancelText="取消"
          onConfirm={onBatchAnalyze}
          onClose={() => setBatchConfirm(false)}
        />
      )}

      {showClassPanel && (
        <ClassAnalysisPanel
          className={classPanelClass}
          onClose={() => setShowClassPanel(false)}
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

function RecordsPanel({
  kind,
  title,
  studentId,
  records,
  total,
  onLoadMore,
  onChanged,
}: {
  kind: CardRecordKind
  title: string
  studentId: string
  records: CardRecord[]
  total: number
  onLoadMore: () => void
  onChanged: () => void | Promise<void>
}) {
  return (
    <div className="archive-tab">
      <section className="card">
        <div className="card-title">{title}</div>
        <CardRecordsTab
          kind={kind}
          studentId={studentId}
          records={records}
          total={total}
          onLoadMore={onLoadMore}
          onChanged={onChanged}
        />
      </section>
    </div>
  )
}

function ArchiveTab({
  student,
  classes,
  studentId,
  onStudentSaved,
}: {
  student: Student
  classes: string[]
  studentId: string
  onStudentSaved: () => Promise<void>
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
    </div>
  )
}

function CardRecordsTab({
  kind,
  studentId,
  records,
  total,
  onLoadMore,
  onChanged,
}: {
  kind: CardRecordKind
  studentId: string
  records: CardRecord[]
  total: number
  onLoadMore: () => void
  onChanged: () => void | Promise<void>
}) {
  const toast = useToast()
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({
    recordTime: new Date().toISOString().slice(0, 10),
    location: '',
    recorderType: '班主任',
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
        recorderType: form.recorderType,
        participants: form.participants,
        content: form.content,
      })
      setShowAdd(false)
      setForm({
        recordTime: new Date().toISOString().slice(0, 10),
        location: '',
        recorderType: '班主任',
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
        <span className="toolbar-hint">时间 · 地点（班级） · 记录人 · 参与人 · 内容</span>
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
                <th scope="col">记录人</th>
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
                  <td>
                    {r.createdBy || '—'}
                    {r.recorderType ? `（${r.recorderType}）` : ''}
                  </td>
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
                  <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-3)' }}>
                    暂无记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {records.length < total && (
          <div style={{ textAlign: 'center', marginTop: 12 }}>
            <button className="btn-ghost" type="button" onClick={onLoadMore}>
              加载更多（共 {total} 条）
            </button>
          </div>
        )}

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
                <div className="field">
                  <label>记录人类型 *</label>
                  <select
                    value={form.recorderType}
                    onChange={(e) => setForm({ ...form, recorderType: e.target.value })}
                  >
                    {['讲师', '助教', '班主任', '教研组'].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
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
  const ai = detail.aiProfile

  if (!ai) {
    return (
      <div className="card">
        <div className="card-title">用户画像</div>
        <div className="note-box">
          尚未生成。请先录入每日出勤，再点击「生成分析」。
        </div>
      </div>
    )
  }

  const learnerType =
    detail.student.personality?.type || ai.learnerType || '—'
  const communication =
    detail.student.personality?.communication || ai.communicationTips || '—'

  const catColor = (cat: string) =>
    cat === '正常' ? 'ok' : cat === '特殊' ? 'warn' : 'gray'
  const payColor = (p: string) =>
    p === '正常' ? 'ok' : p === '需关注' ? 'warn' : 'risk'

  return (
    <div className="card">
      <div className="card-title">用户画像</div>
      {(ai.studentCategory || ai.paymentLevel) && (
        <div className="tag-row" style={{ marginBottom: 12 }}>
          <span className={`badge ${catColor(ai.studentCategory)}`}>
            教学分类 · {ai.studentCategory || '—'}
          </span>
          <span className={`badge ${payColor(ai.paymentLevel)}`}>
            付费倾向 · {ai.paymentLevel || '—'}
          </span>
        </div>
      )}
      {!!ai.behaviorTags?.length && (
        <div className="tag-row">
          {ai.behaviorTags.map((t) => (
            <span className="tag" key={t}>
              {t}
            </span>
          ))}
        </div>
      )}
      <div className="info-item" style={{ marginTop: 12 }}>
        <div className="k">整体画像</div>
        <div className="v">{ai.summary}</div>
      </div>
      <div className="info-item" style={{ marginTop: 10 }}>
        <div className="k">学习者类型</div>
        <div className="v">{learnerType}</div>
      </div>
      {!!ai.teachingStrategy && (
        <div className="info-item" style={{ marginTop: 10 }}>
          <div className="k">教学应对策略</div>
          <div className="v">{ai.teachingStrategy}</div>
        </div>
      )}
      {!!ai.paymentStrategy && (
        <div className="info-item" style={{ marginTop: 10 }}>
          <div className="k">付费转化策略</div>
          <div className="v">{ai.paymentReason ? `${ai.paymentReason}；${ai.paymentStrategy}` : ai.paymentStrategy}</div>
        </div>
      )}
      <div className="info-item" style={{ marginTop: 10 }}>
        <div className="k">沟通建议</div>
        <div className="v">{communication}</div>
      </div>
      {!!ai.suggestedActions?.length && (
        <div className="info-item" style={{ marginTop: 10 }}>
          <div className="k">跟进建议</div>
          <div className="tag-row">
            {ai.suggestedActions.map((a) => (
              <span className="tag" key={a}>
                {a}
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="info-item" style={{ marginTop: 10 }}>
        <div className="k">风险说明</div>
        <div className="v">{ai.riskNarrative || '—'}</div>
      </div>
      {(ai.homeroomStrategy || ai.instructorStrategy || ai.assistantStrategy) && (
        <div className="card-blocks" style={{ marginTop: 12 }}>
          {ai.homeroomStrategy && (
            <div className="chip-block">
              <div className="chip-block-title">班主任（签约·家长）</div>
              <div className="v">{ai.homeroomStrategy}</div>
            </div>
          )}
          {ai.instructorStrategy && (
            <div className="chip-block">
              <div className="chip-block-title">讲师（教学）</div>
              <div className="v">{ai.instructorStrategy}</div>
            </div>
          )}
          {ai.assistantStrategy && (
            <div className="chip-block">
              <div className="chip-block-title">助教（1对1）</div>
              <div className="v">{ai.assistantStrategy}</div>
            </div>
          )}
        </div>
      )}
      <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 12 }}>
        {ai.createdAt} · {ai.model} · 置信度 {ai.confidence}
      </div>
    </div>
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
        <div className="card-title">每日记录明细</div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data">
            <thead>
              <tr>
                <th scope="col">日期</th>
                <th scope="col">星期</th>
                <th scope="col">出勤</th>
                <th scope="col">点评</th>
              </tr>
            </thead>
            <tbody>
              {[...logs].reverse().map((l) => (
                <tr key={l.date}>
                  <td className="mono">{l.date}</td>
                  <td>{l.weekday}</td>
                  <td>{l.attendance}</td>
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
    comment: '',
  })
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const result = await dataApi.upsertLog(studentId, form.date, {
        attendance: form.attendance,
        comment: form.comment,
      })
      toast.success('每日出勤已保存')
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
        <h2>录入每日出勤</h2>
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
