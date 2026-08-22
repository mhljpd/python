import { useEffect, useMemo, useRef, useState } from 'react'
import { Link2, Download } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { dataApi, surveyApi } from '../api'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { Portal } from '../components/Portal'
import { useToast } from '../components/Toast'
import type { SurveyField, SurveySubmission } from '../types'
import { absoluteAppUrl } from '../lib/base'

type StatusFilter = 'pending' | 'merged' | ''

function copyText(text: string) {
  // 优先用 Clipboard API；非安全上下文(LAN IP / http)或未授权的旧浏览器退回 execCommand
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text)
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'
  ta.style.left = '-9999px'
  document.body.appendChild(ta)
  ta.select()
  try {
    document.execCommand('copy')
  } finally {
    document.body.removeChild(ta)
  }
  return Promise.resolve()
}

export function SurveyCollectPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [classes, setClasses] = useState<string[]>([])
  const [className, setClassName] = useState('')
  const [classMenuOpen, setClassMenuOpen] = useState(false)
  const [status, setStatus] = useState<StatusFilter>('pending')
  const [list, setList] = useState<SurveySubmission[]>([])
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [merging, setMerging] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null)
  const [metaFields, setMetaFields] = useState<SurveyField[]>([])
  const [linkClass, setLinkClass] = useState('')
  const [linkSign, setLinkSign] = useState('')
  const [linkLoading, setLinkLoading] = useState(false)
  const reqSeq = useRef(0)

  useEffect(() => {
    surveyApi
      .definition()
      .then((m) => setMetaFields(m.fields))
      .catch(() => {
        /* 定义加载失败不阻塞答卷列表 */
      })
  }, [])

  // 按 section 分组定义字段，用于表单式展示
  const sections = useMemo(() => {
    const map = new Map<string, SurveyField[]>()
    for (const f of metaFields) {
      if (!map.has(f.section)) map.set(f.section, [])
      map.get(f.section)!.push(f)
    }
    return Array.from(map.entries())
  }, [metaFields])

  useEffect(() => {
    dataApi
      .classes()
      .then((c) => {
        setClasses(c)
        if (c.length) setClassName(c[0])
      })
      .catch((e) => toast.error(e instanceof ApiError ? e.message : '加载班级失败'))
  }, [toast])

  async function load(cls = className, st: StatusFilter = status) {
    if (!cls) return
    const seq = ++reqSeq.current
    setLoading(true)
    try {
      const r = await surveyApi.submissions({ className: cls, status: st || undefined })
      if (seq === reqSeq.current) setList(r)
    } catch (err) {
      if (seq === reqSeq.current) {
        toast.error(err instanceof ApiError ? err.message : '加载答卷失败')
        setList([])
      }
    } finally {
      if (seq === reqSeq.current) setLoading(false)
    }
  }

  useEffect(() => {
    if (className) void load(className, status)
  }, [className, status])

  async function openLinkModal() {
    if (!className) return
    setLinkLoading(true)
    try {
      const r = await surveyApi.classLink(className)
      setLinkClass(r.className)
      setLinkSign(r.sign)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '生成链接失败')
    } finally {
      setLinkLoading(false)
    }
  }

  function closeLinkModal() {
    setLinkClass('')
    setLinkSign('')
  }

  function surveyLinkFor(cls: string, sign: string): string {
    return absoluteAppUrl(
      `/survey/${encodeURIComponent(cls)}?s=${encodeURIComponent(sign)}`,
    )
  }

  async function handleMerge(sub: SurveySubmission) {
    setMerging(true)
    try {
      const r = await surveyApi.merge(sub.id)
      toast.success(`学生「${sub.studentName}」${r.message}`)
      await load(className, status)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '合并失败')
    } finally {
      setMerging(false)
    }
  }

  async function handleExport() {
    if (exporting) return
    setExporting(true)
    try {
      await surveyApi.exportExcel(className || undefined)
      toast.success(`已导出${className ? `「${className}」` : '全部'}答卷 Excel`)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '导出失败')
    } finally {
      setExporting(false)
    }
  }

  async function handleDelete(sub: SurveySubmission) {
    try {
      await surveyApi.remove(sub.id)
      toast.success(`已删除答卷「${sub.studentName}」`)
      setConfirmDelete(null)
      await load(className, status)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  if (user?.role !== 'admin' && user?.role !== 'homeroom') {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1>无权限</h1>
          <p>仅管理员与班主任可管理问卷收集与合并</p>
        </div>
      </div>
    )
  }

  const pendingCount = list.filter((s) => s.status === 'pending').length

  return (
    <div className="sub-page">
      <header className="page-header">
        <div>
          <h1 className="page-title">问卷收集</h1>
          <p className="page-subtitle">生成问卷链接发给学生填写，按手机号合并到学籍档案，未匹配到则自动建档</p>
        </div>
      </header>

      <div className="page-body" style={{ maxWidth: 960, margin: '0 auto' }}>
        <div className="card">
          <div
            className="card-title"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}
          >
            <span>答卷列表</span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <div
                className="class-dropdown"
                style={{ flex: 'none' }}
                onMouseEnter={() => setClassMenuOpen(true)}
                onMouseLeave={() => setClassMenuOpen(false)}
              >
                <button
                  type="button"
                  className="class-dropdown-trigger"
                  disabled={classes.length === 0}
                >
                  {className || '选择班级'}
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    aria-hidden
                    className={classMenuOpen ? 'chevron open' : 'chevron'}
                  >
                    <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                </button>
                {classMenuOpen && (
                  <div className="class-dropdown-panel survey-panel-anim">
                    {classes.length === 0 && (
                      <div className="class-dropdown-item" style={{ color: 'var(--text-3)' }}>
                        暂无班级
                      </div>
                    )}
                    {classes.map((c) => (
                      <div
                        key={c}
                        className={`class-dropdown-item ${className === c ? 'selected' : ''}`}
                        onClick={() => {
                          setClassName(c)
                          setClassMenuOpen(false)
                        }}
                      >
                        {c}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <button type="button" className="btn-ghost" onClick={openLinkModal} disabled={!className || linkLoading}>
                {linkLoading ? '生成中…' : (<><Link2 size={16} />生成链接</>)}
              </button>
              <button
                type="button"
                className="btn-ghost"
                onClick={handleExport}
                disabled={exporting}
                title={`导出${className ? `「${className}」` : '全部班级'}的全部答卷（含待合并与已合并）`}
              >
                {exporting ? '导出中…' : (<><Download size={16} />导出 Excel</>)}
              </button>
              {(
                [
                  ['pending', '待合并'],
                  ['merged', '已合并'],
                  ['', '全部'],
                ] as [StatusFilter, string][]
              ).map(([k, label]) => (
                <button
                  key={k || 'all'}
                  type="button"
                  className={`btn-ghost ${status === k ? 'nav-active' : ''}`}
                  onClick={() => setStatus(k)}
                >
                  {label}
                  {k === 'pending' ? ` (${pendingCount})` : ''}
                </button>
              ))}
            </div>
          </div>
          <div className="card-sub">
            手机号为唯一识别依据：答卷手机号匹配到该班学籍学生则合并更新档案；未匹配则自动为学生建档。
          </div>

          {loading ? (
            <div className="empty-hint">加载中…</div>
          ) : list.length === 0 ? (
            <div className="empty-hint">
              {status === '' ? '暂无答卷' : status === 'merged' ? '还没有已合并答卷' : '没有待合并答卷，先复制链接发给学生填写吧'}
            </div>
          ) : (
            list.map((sub) => {
              const isMerged = sub.status === 'merged'
              const open = expanded === sub.id
              const data = sub.data || {}
              return (
                <div key={sub.id} className="survey-row">
                  <div className="survey-row-head">
                    <span style={{ fontWeight: 600 }}>{sub.studentName}</span>
                    <span className="badge gray">{sub.className}</span>
                    <span className={`badge ${isMerged ? 'ok' : 'warn'}`}>
                      {isMerged ? '已合并' : '待合并'}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
                      {new Date(sub.submittedAt).toLocaleString()}
                    </span>
                    <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ padding: '4px 10px', fontSize: 12 }}
                        onClick={() => setExpanded(open ? null : sub.id)}
                      >
                        {open ? '收起' : '详情'}
                      </button>
                      {!isMerged && (
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ padding: '4px 12px', fontSize: 12 }}
                          disabled={merging}
                          onClick={() => handleMerge(sub)}
                        >
                          合并
                        </button>
                      )}
                      {confirmDelete === sub.id ? (
                        <>
                          <button
                            type="button"
                            className="btn-primary"
                            style={{ padding: '4px 10px', fontSize: 12, background: 'var(--red)' }}
                            onClick={() => handleDelete(sub)}
                          >
                            确认删除
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            style={{ padding: '4px 10px', fontSize: 12 }}
                            onClick={() => setConfirmDelete(null)}
                          >
                            取消
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="btn-ghost"
                          style={{ padding: '4px 10px', fontSize: 12, color: 'var(--red)' }}
                          onClick={() => setConfirmDelete(sub.id)}
                          title="删除该答卷"
                        >
                          删除
                        </button>
                      )}
                    </span>
                  </div>
                  {open && (
                    <div className="survey-row-detail">
                      {sections.map(([section, fields]) => {
                        const filled = fields.filter(
                          (f) => data[f.key] !== undefined && data[f.key] !== null && data[f.key] !== '',
                        )
                        if (filled.length === 0) return null
                        return (
                          <div key={section} style={{ marginBottom: 12 }}>
                            <div className="survey-section-title">{section}</div>
                            <div className="survey-field-grid">
                              {filled.map((f) => (
                                <div key={f.key} className="survey-field">
                                  <div className="survey-field-label">
                                    {f.label}
                                    {f.overlap && (
                                      <span className="badge ok" style={{ marginLeft: 6, fontSize: 10, padding: '1px 5px' }}>
                                        入档
                                      </span>
                                    )}
                                  </div>
                                  <div className="survey-field-value">
                                    {String(data[f.key])}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )
                      })}
                      {sections.every(
                        ([, fields]) =>
                          fields.filter(
                            (f) => data[f.key] !== undefined && data[f.key] !== null && data[f.key] !== '',
                          ).length === 0,
                      ) && <div className="empty-hint">该答卷未填写任何字段</div>}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>

      {linkClass && linkSign && (
        <Portal>
          <div className="modal-backdrop" onClick={closeLinkModal}>
          <div
            className="modal"
            style={{ width: 'min(440px, 100%)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: '0 0 4px' }}>问卷链接</h2>
            <p style={{ margin: '0 0 16px', color: 'var(--text-3)', fontSize: 12.5 }}>
              班级「{className}」· 分享链接或二维码给学生填写
            </p>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
              <div
                style={{
                  flexShrink: 0,
                  padding: 10,
                  background: '#fff',
                  borderRadius: 8,
                  width: 148,
                  height: 148,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <QRCodeSVG
                  value={surveyLinkFor(linkClass, linkSign)}
                  size={128}
                  bgColor="#ffffff"
                  fgColor="#12171e"
                  level="M"
                />
              </div>
              <div style={{ flex: 1, minWidth: 0, fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-2)' }}>
                <div style={{ marginBottom: 8 }}>
                  学生用手机扫码即可打开问卷填写，无需登录。
                </div>
                <div
                  style={{
                    wordBreak: 'break-all',
                    color: 'var(--text-1)',
                    background: 'var(--bg-1)',
                    border: '1px solid var(--panel-border)',
                    borderRadius: 6,
                    padding: '8px 10px',
                    marginBottom: 10,
                    fontSize: 12,
                  }}
                >
                  {surveyLinkFor(linkClass, linkSign)}
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ width: '100%' }}
                  onClick={async () => {
                    await copyText(surveyLinkFor(linkClass, linkSign))
                    toast.success('问卷链接已复制')
                  }}
                >
                  复制链接
                </button>
              </div>
            </div>
            <div style={{ marginTop: 16, textAlign: 'right' }}>
              <button type="button" className="btn-ghost" onClick={closeLinkModal}>
                关闭
              </button>
            </div>
          </div>
        </div>
      </Portal>
    )}
    </div>
  )
}