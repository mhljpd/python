import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { classesApi } from '../api'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { ConfirmModal } from '../components/ConfirmModal'
import { useToast } from '../components/Toast'

type ClassItem = {
  id: string
  name: string
  status: 'active' | 'disabled'
  createdAt: string
  studentCount: number
}

export function AdminClassesPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [list, setList] = useState<ClassItem[]>([])
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ClassItem | null>(null)

  const load = useCallback(async () => {
    setList(await classesApi.manage())
  }, [])

  useEffect(() => {
    load().catch((e) =>
      toast.error(e instanceof ApiError ? e.message : '加载失败'),
    )
  }, [load, toast])

  if (user?.role !== 'admin') {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1>无权限</h1>
          <p>仅管理员可管理班级</p>
          <Link to="/">返回工作台</Link>
        </div>
      </div>
    )
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      await classesApi.create(name.trim())
      setName('')
      await load()
      toast.success('班级已创建')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '创建失败')
    } finally {
      setLoading(false)
    }
  }

  function startEdit(item: ClassItem) {
    setEditingId(item.id)
    setEditName(item.name)
  }

  function cancelEdit() {
    setEditingId(null)
    setEditName('')
  }

  async function saveEdit(item: ClassItem) {
    const next = editName.trim()
    if (!next) {
      toast.error('班级名称不能为空')
      return
    }
    if (next === item.name) {
      cancelEdit()
      return
    }
    setSavingEdit(true)
    try {
      await classesApi.patch(item.id, { name: next })
      cancelEdit()
      await load()
      toast.success('班级名称已更新')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '重命名失败')
    } finally {
      setSavingEdit(false)
    }
  }

  async function toggleStatus(item: ClassItem) {
    try {
      await classesApi.patch(item.id, {
        status: item.status === 'active' ? 'disabled' : 'active',
      })
      await load()
      toast.success(item.status === 'active' ? '班级已停用' : '班级已启用')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '更新失败')
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await classesApi.remove(deleteTarget.id)
      if (editingId === deleteTarget.id) cancelEdit()
      setDeleteTarget(null)
      await load()
      toast.success('班级已删除')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '删除失败')
    }
  }

  return (
    <div className="shell">
      <div className="topbar">
        <div className="brand">
          <div>
            <h1>班级管理</h1>
            <p>维护班级主数据，供建档与教师绑定</p>
          </div>
        </div>
        <div className="top-actions" style={{ marginLeft: 'auto' }}>
          <Link className="btn-ghost" to="/">
            返回工作台
          </Link>
        </div>
      </div>
      <div className="detail-inner" style={{ maxWidth: 900, margin: '0 auto' }}>
        <div className="card">
          <div className="card-title">新增班级</div>
          <form
            onSubmit={onCreate}
            style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}
          >
            <div className="field" style={{ flex: 1, minWidth: 200, marginBottom: 0 }}>
              <label>班级名称</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：一年级3班"
                required
              />
            </div>
            <button className="btn-primary" disabled={loading}>
              {loading ? '提交中…' : '添加'}
            </button>
          </form>
        </div>
        <div className="card">
          <div className="card-title">班级列表</div>
          <div className="card-sub">修改名称会同步更新学生档案与教师绑定</div>
          <table className="data">
            <thead>
              <tr>
                <th scope="col">班级名称</th>
                <th scope="col">状态</th>
                <th scope="col">学生数</th>
                <th scope="col">操作</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.id}>
                  <td>
                    {editingId === c.id ? (
                      <input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        autoFocus
                        style={{ width: '100%', maxWidth: 240 }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            void saveEdit(c)
                          }
                          if (e.key === 'Escape') cancelEdit()
                        }}
                      />
                    ) : (
                      c.name
                    )}
                  </td>
                  <td>
                    <span className={`badge ${c.status === 'active' ? 'ok' : 'gray'}`}>
                      {c.status === 'active' ? '启用' : '停用'}
                    </span>
                  </td>
                  <td className="mono">{c.studentCount}</td>
                  <td style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {editingId === c.id ? (
                      <>
                        <button
                          className="btn-primary"
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void saveEdit(c)}
                        >
                          {savingEdit ? '保存中…' : '保存'}
                        </button>
                        <button className="btn-ghost" type="button" onClick={cancelEdit}>
                          取消
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          className="btn-ghost"
                          type="button"
                          aria-label={`编辑 ${c.name} 名称`}
                          onClick={() => startEdit(c)}
                        >
                          编辑名称
                        </button>
                        <button
                          className="btn-ghost"
                          type="button"
                          aria-label={c.status === 'active' ? `停用 ${c.name}` : `启用 ${c.name}`}
                          onClick={() => toggleStatus(c)}
                        >
                          {c.status === 'active' ? '停用' : '启用'}
                        </button>
                        <button
                          className="btn-ghost"
                          type="button"
                          aria-label={`删除 ${c.name}`}
                          onClick={() => setDeleteTarget(c)}
                        >
                          删除
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!list.length && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-3)' }}>
                    暂无班级，请先添加
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {deleteTarget && (
        <ConfirmModal
          title="确认删除班级"
          message={`即将删除班级「${deleteTarget.name}」。\n如该班级下仍有学生，删除可能会失败或影响档案展示。`}
          confirmText="删除"
          cancelText="取消"
          danger
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  )
}
