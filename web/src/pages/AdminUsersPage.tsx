import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { usersApi, dataApi } from '../api'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { useToast } from '../components/Toast'
import { ROLE_LABELS, roleNeedsClasses, type Role, type User } from '../types'

const STAFF_ROLES: Role[] = ['homeroom', 'instructor', 'assistant']

export function AdminUsersPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [list, setList] = useState<User[]>([])
  const [classes, setClasses] = useState<string[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({
    username: '',
    password: '',
    displayName: '',
    role: 'homeroom' as Role,
    classes: [] as string[],
  })

  const load = useCallback(async () => {
    const [users, cls] = await Promise.all([usersApi.list(), dataApi.classes()])
    setList(users)
    setClasses(cls)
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
          <p>仅管理员可管理账号</p>
          <Link to="/">返回工作台</Link>
        </div>
      </div>
    )
  }

  function resetForm() {
    setForm({
      username: '',
      password: '',
      displayName: '',
      role: 'homeroom',
      classes: [],
    })
  }

  function toggleClass(name: string) {
    setForm((f) => ({
      ...f,
      classes: f.classes.includes(name)
        ? f.classes.filter((c) => c !== name)
        : [...f.classes, name],
    }))
  }

  async function onCreate(e: FormEvent) {
    e.preventDefault()
    try {
      await usersApi.create({
        username: form.username.trim(),
        password: form.password,
        displayName: form.displayName.trim() || undefined,
        role: form.role,
        classes: roleNeedsClasses(form.role) ? form.classes : [],
      })
      resetForm()
      setShowCreate(false)
      await load()
      toast.success('账号已创建')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '创建失败')
    }
  }

  async function saveUserClasses(u: User, next: string[]) {
    try {
      await usersApi.patch(u.id, { classes: next })
      setEditingId(null)
      await load()
      toast.success('负责班级已更新')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '更新失败')
    }
  }

  return (
    <div className="shell">
      <div className="topbar">
        <div className="brand">
          <div>
            <h1>账号管理</h1>
            <p>账号列表 · 班主任 / 讲师 / 助教按班级隔离</p>
          </div>
        </div>
        <div className="top-actions" style={{ marginLeft: 'auto' }}>
          <Link className="btn-ghost" to="/">
            返回工作台
          </Link>
        </div>
      </div>

      <div className="detail-inner" style={{ maxWidth: 960, margin: '0 auto' }}>
        <div className="card">
          <div
            className="card-title"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
          >
            <span>账号列表</span>
            <button
              className="btn-primary"
              type="button"
              onClick={() => {
                resetForm()
                setShowCreate(true)
              }}
            >
              创建账号
            </button>
          </div>
          <div className="card-sub">
            非管理员角色只能看到自己绑定班级的学生
          </div>
          <table className="data">
            <thead>
              <tr>
                <th scope="col">用户名</th>
                <th scope="col">显示名</th>
                <th scope="col">角色</th>
                <th scope="col">负责班级</th>
                <th scope="col">操作</th>
              </tr>
            </thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.id}>
                  <td className="mono">{u.username}</td>
                  <td>{u.displayName}</td>
                  <td>{ROLE_LABELS[u.role] || u.role}</td>
                  <td>
                    {editingId === u.id && roleNeedsClasses(u.role) ? (
                      <div className="check-grid">
                        {classes.map((c) => (
                          <label key={c} className="check-item">
                            <input
                              type="checkbox"
                              checked={u.classes.includes(c)}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...new Set([...u.classes, c])]
                                  : u.classes.filter((x) => x !== c)
                                setList((prev) =>
                                  prev.map((x) =>
                                    x.id === u.id ? { ...x, classes: next } : x,
                                  ),
                                )
                              }}
                            />
                            {c}
                          </label>
                        ))}
                      </div>
                    ) : (
                      u.classes.join('、') || '—'
                    )}
                  </td>
                  <td>
                    {roleNeedsClasses(u.role) &&
                      (editingId === u.id ? (
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            className="btn-primary"
                            type="button"
                            onClick={() => saveUserClasses(u, u.classes)}
                          >
                            保存
                          </button>
                          <button
                            className="btn-ghost"
                            type="button"
                            onClick={() => {
                              setEditingId(null)
                              void load()
                            }}
                          >
                            取消
                          </button>
                        </div>
                      ) : (
                        <button
                          className="btn-ghost"
                          type="button"
                          onClick={() => setEditingId(u.id)}
                        >
                          改班级
                        </button>
                      ))}
                  </td>
                </tr>
              ))}
              {!list.length && (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-3)' }}>
                    暂无账号
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)}>
          <form
            className="modal"
            style={{ width: 'min(520px, 100%)' }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={onCreate}
          >
            <h2>创建账号</h2>
            <div className="field">
              <label>用户名 *</label>
              <input
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                required
                autoFocus
              />
            </div>
            <div className="field">
              <label>密码 *</label>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
                minLength={6}
              />
            </div>
            <div className="field">
              <label>显示名</label>
              <input
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              />
            </div>
            <div className="field">
              <label>角色 *</label>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as Role, classes: [] })
                }
              >
                {STAFF_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
                <option value="admin">{ROLE_LABELS.admin}</option>
              </select>
            </div>
            {roleNeedsClasses(form.role) && (
              <div className="field">
                <label>负责班级（可多选）*</label>
                {!classes.length ? (
                  <div className="note-box">暂无启用班级，请先去班级管理添加</div>
                ) : (
                  <div className="check-grid">
                    {classes.map((c) => (
                      <label key={c} className="check-item">
                        <input
                          type="checkbox"
                          checked={form.classes.includes(c)}
                          onChange={() => toggleClass(c)}
                        />
                        {c}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setShowCreate(false)}
              >
                取消
              </button>
              <button className="btn-primary" type="submit">
                创建
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
