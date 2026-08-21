import { useState } from 'react'
import { dataApi } from '../api'
import { ApiError } from '../api/client'
import { useModalFocus } from '../hooks/useModalFocus'
import { Portal } from './Portal'
import { useToast } from './Toast'

const EXPECTED_HEADERS = [
  '学生姓名',
  '电话',
  '性别',
  '毕业时间',
  '学历',
  '专业',
  '试听进班时间',
  '离开班级时间',
  '特殊备注情况',
  '签约意向沟通&问题反馈',
  '是否签约',
]

export function ImportModal({
  onClose,
  onImported,
}: {
  onClose: () => void
  onImported: () => Promise<void>
}) {
  const toast = useToast()
  const modalRef = useModalFocus<HTMLDivElement>()
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{
    className: string
    imported: number
    skipped: number
    errors: Array<{ row: number; name: string; error: string }>
  } | null>(null)

  async function handleSubmit() {
    if (!file) return
    setLoading(true)
    setResult(null)
    try {
      const r = await dataApi.importStudents(file)
      setResult(r)
      toast.success(`班级「${r.className}」：导入 ${r.imported} 人`)
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '导入失败')
    } finally {
      setLoading(false)
    }
  }

  async function handleDone() {
    await onImported()
    onClose()
  }

  return (
    <Portal>
      <div
        ref={modalRef}
        className="modal-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget && !loading) onClose()
        }}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal" style={{ width: 'min(560px, 100%)' }}>
          <h2 style={{ margin: '0 0 4px' }}>导入学生</h2>
          <p style={{ margin: '0 0 16px', color: 'var(--text-3)', fontSize: 12.5, lineHeight: 1.5 }}>
            支持 .xlsx / .xls 格式。第一行为班级标题，第二行为表头，第三行起为学生数据。
            「离开班级时间 / 特殊备注情况 / 签约意向沟通&问题反馈 / 是否签约」四列可为空；
            「特殊备注情况」将导入为学生标签。
          </p>

          {!result ? (
            <>
              {/* 预期表头展示 */}
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 4 }}>
                  预期表头（按顺序）：
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {EXPECTED_HEADERS.map((h) => (
                    <span
                      key={h}
                      style={{
                        fontSize: 11,
                        padding: '2px 6px',
                        borderRadius: 4,
                        background: 'var(--bg-2)',
                        color: 'var(--text-2)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      {h}
                    </span>
                  ))}
                </div>
              </div>

              {/* 文件上传区域 */}
              <div
                style={{
                  border: '2px dashed var(--border)',
                  borderRadius: 8,
                  padding: '24px 16px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  background: file ? 'var(--bg-2)' : 'transparent',
                  marginBottom: 16,
                }}
                onClick={() => document.getElementById('import-modal-file')?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  const f = e.dataTransfer.files[0]
                  if (f && (f.name.endsWith('.xlsx') || f.name.endsWith('.xls'))) {
                    setFile(f)
                  } else {
                    toast.error('请选择 .xlsx 或 .xls 文件')
                  }
                }}
              >
                <input
                  id="import-modal-file"
                  type="file"
                  accept=".xlsx,.xls"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) setFile(f)
                    e.target.value = ''
                  }}
                />
                {file ? (
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)' }}>
                      {file.name}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 4 }}>
                      {(file.size / 1024).toFixed(1)} KB
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: 24, marginBottom: 4 }}>📂</div>
                    <div style={{ fontSize: 13, color: 'var(--text-2)' }}>
                      点击选择文件，或将 Excel 文件拖拽到此处
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={onClose} disabled={loading}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!file || loading}
                  onClick={handleSubmit}
                >
                  {loading ? '导入中…' : '开始导入'}
                </button>
              </div>
            </>
          ) : (
            <>
              {/* 导入结果 */}
              <div style={{ marginBottom: 16 }}>
                <div
                  style={{
                    padding: 12,
                    borderRadius: 6,
                    background: 'var(--bg-2)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
                    班级：{result.className}
                  </div>
                  <div style={{ display: 'flex', gap: 16, fontSize: 13 }}>
                    <span style={{ color: 'var(--teal)' }}>导入 {result.imported} 人</span>
                    {result.skipped > 0 && (
                      <span style={{ color: 'var(--amber)' }}>跳过 {result.skipped} 人（已存在）</span>
                    )}
                  </div>
                </div>
              </div>

              {result.errors.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 12, color: 'var(--red)', marginBottom: 4 }}>
                    以下 {result.errors.length} 行导入失败：
                  </div>
                  <div
                    style={{
                      maxHeight: 160,
                      overflowY: 'auto',
                      fontSize: 12,
                      color: 'var(--text-2)',
                    }}
                  >
                    {result.errors.slice(0, 20).map((e) => (
                      <div
                        key={e.row}
                        style={{
                          padding: '2px 0',
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        第{e.row}行「{e.name}」：{e.error}
                      </div>
                    ))}
                    {result.errors.length > 20 && (
                      <div style={{ color: 'var(--text-3)', paddingTop: 4 }}>
                        ...还有 {result.errors.length - 20} 条错误
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="modal-actions">
                <button type="button" className="btn-primary" onClick={handleDone}>
                  完成
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </Portal>
  )
}