import { useEffect, useState } from 'react'
import { Portal } from './Portal'
import { DropdownSelect } from './DropdownSelect'
import { dataApi } from '../api'
import type {
  ClassAnalysisRecord,
  ClassAnalysisSnapshot,
  ClassStudentResult,
} from '../types'

const CATEGORY_BADGE: Record<string, string> = { 正常: 'ok', 特殊: 'warn' }
const PAYMENT_BADGE: Record<string, string> = { 正常: 'ok', 需关注: 'warn', 缴费困难: 'risk' }

function timeLabel(dt: string) {
  return dt.replace('T', ' ').slice(5, 16)
}

function StudentCard({ s }: { s: ClassStudentResult }) {
  return (
    <div className="class-s-card" style={cardStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span
          style={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 12,
            fontWeight: 700,
            color: s.ok ? '#f5f8ff' : '#9aa5b5',
            background: s.ok
              ? s.paymentLevel === '缴费困难' || s.studentCategory === '特殊'
                ? 'var(--red)'
                : 'var(--accent)'
              : 'var(--gray-soft)',
          }}
        >
          {s.name[0]}
        </span>
        <strong style={{ fontSize: 14 }}>{s.name}</strong>
        {!s.ok && <span className="badge warn">未生成</span>}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 6 }}>
          <span className={`badge ${CATEGORY_BADGE[s.studentCategory] ?? 'gray'}`}>教学·{s.studentCategory}</span>
          <span className={`badge ${PAYMENT_BADGE[s.paymentLevel] ?? 'gray'}`}>付费·{s.paymentLevel}</span>
        </span>
      </div>
      <p style={summaryStyle}>{s.summary}</p>
      {s.behaviorTags && s.behaviorTags.length > 0 && (
        <div style={{ marginBottom: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {s.behaviorTags.map((t, i) => (
            <span key={i} style={{ fontSize: 11, background: 'var(--panel-hover)', color: 'var(--text-2)', padding: '2px 7px', borderRadius: 999 }}>
              {t}
            </span>
          ))}
        </div>
      )}
      <div style={{ fontSize: 12, color: 'var(--text-3)', lineHeight: 1.7 }}>
        <div><b style={{ color: 'var(--text-2)' }}>教学策略：</b>{s.teachingStrategy}</div>
        <div><b style={{ color: 'var(--text-2)' }}>付费转化：</b>{s.paymentStrategy}</div>
        <div><b style={{ color: 'var(--text-2)' }}>班主任：</b>{s.homeroomStrategy}</div>
      </div>
    </div>
  )
}

const cardStyle: React.CSSProperties = {
  background: 'var(--panel)',
  border: '1px solid var(--panel-border)',
  borderRadius: 10,
  padding: 14,
}

const summaryStyle: React.CSSProperties = {
  margin: '0 0 8px',
  fontSize: 12.5,
  lineHeight: 1.65,
  color: 'var(--text-2)',
}

export function ClassAnalysisPanel({
  className,
  onClose,
}: {
  className: string
  onClose: () => void
}) {
  const [records, setRecords] = useState<ClassAnalysisRecord[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    dataApi
      .classAnalyses(className, 20)
      .then((res) => {
        if (!alive) return
        setRecords(res)
        if (res.length) setActiveId(res[0].id)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [className])

  const snap: ClassAnalysisSnapshot | null =
    records.find((r) => r.id === activeId)?.snapshot ?? null

  return (
    <Portal>
      <div
        className="modal-backdrop"
        style={{ alignItems: 'flex-start', padding: '28px 16px', overflowY: 'auto' }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal" style={{ width: 'min(1100px, 100%)', padding: 0, overflow: 'hidden' }}>
          {/* 头部 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '16px 20px', borderBottom: '1px solid var(--divider)' }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>班级学员分析 · {className}</h2>
            {records.length > 1 && (
              <div style={{ marginLeft: 'auto' }}>
                <DropdownSelect
                  value={activeId ?? records[0].id}
                  onChange={(v) => setActiveId(Number(v))}
                  options={records.map((r) => ({
                    value: r.id,
                    label: `${timeLabel(r.createdAt)}（成功 ${r.snapshot.ok}/${r.snapshot.total}）`,
                  }))}
                  width={300}
                  ariaLabel="选择分析记录"
                />
              </div>
            )}
            <button type="button" className="btn-ghost" onClick={onClose} aria-label="关闭">
              ✕
            </button>
          </div>

          {!snap ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)' }}>
              {records.length === 0 ? '该班级暂无分析结果，请先在班级列表使用「一键分析」' : '加载中…'}
            </div>
          ) : (
            <>
              {/* 统计摘要 */}
              <div style={{ padding: '14px 20px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, borderBottom: '1px solid var(--divider)' }}>
                <div style={statBoxStyle}>
                  <div style={statNumStyle}>
                    {Math.round((snap.ok / Math.max(snap.total, 1)) * 100)}%（{snap.ok}/{snap.total}）
                  </div>
                  <div style={statLabelStyle}>生成成功率</div>
                </div>
                <div style={statBoxStyle}>
                  <div style={statNumStyle}>
                    正常 {snap.distribution.studentCategory['正常']} · 特殊 {snap.distribution.studentCategory['特殊']}
                  </div>
                  <div style={statLabelStyle}>教学难度分布</div>
                </div>
                <div style={statBoxStyle}>
                  <div style={statNumStyle}>
                    正常 {snap.distribution.paymentLevel['正常']} · 关注 {snap.distribution.paymentLevel['需关注']} · 困难{' '}
                    {snap.distribution.paymentLevel['缴费困难']}
                  </div>
                  <div style={statLabelStyle}>付费倾向分布</div>
                </div>
                <div style={statBoxStyle}>
                  <div style={{ ...statNumStyle, color: snap.riskStudents.length ? 'var(--red)' : 'var(--text-1)' }}>
                    ▲ {snap.riskStudents.length} 人
                  </div>
                  <div style={statLabelStyle}>重点风险（流失 / 缴费困难）</div>
                </div>
              </div>

              {/* 风险名单 */}
              {snap.riskStudents.length > 0 && (
                <div style={{ padding: '10px 20px', borderBottom: '1px solid var(--divider)', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontSize: 12, color: 'var(--red)', fontWeight: 600 }}>重点风险：</span>
                  {snap.riskStudents.map((r) => (
                    <span key={r.id} className="badge risk">
                      {r.name} · {r.level}
                    </span>
                  ))}
                </div>
              )}

              {/* 学生结果列表 */}
              <div
                style={{
                  padding: 16,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                  gap: 12,
                }}
              >
                {snap.students.map((s) => (
                  <StudentCard key={s.id} s={s} />
                ))}
              </div>

              <div style={{ padding: '6px 20px 14px', fontSize: 11, color: 'var(--text-3)' }}>
                生成于 {timeLabel(snap.generatedAt)} · 模型 {snap.model || '—'} · {snap.promptVersion}
              </div>
            </>
          )}
        </div>
      </div>
    </Portal>
  )
}

const statBoxStyle: React.CSSProperties = {
  background: 'var(--panel-hover)',
  borderRadius: 8,
  padding: '10px 12px',
}

const statNumStyle: React.CSSProperties = {
  fontSize: 16,
  fontWeight: 700,
  color: 'var(--text-1)',
  whiteSpace: 'nowrap',
}

const statLabelStyle: React.CSSProperties = {
  fontSize: 11,
  color: 'var(--text-3)',
  marginTop: 2,
}