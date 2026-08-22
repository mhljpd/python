import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { LogoWithText } from '../components/Logo'
import { withBase } from '../lib/base'

export function RegisterPage() {
  const { user, register } = useAuth()
  const nav = useNavigate()
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  /** 探测到系统已初始化后展示「注册已关闭」 */
  const [registerOpen, setRegisterOpen] = useState(true)

  useEffect(() => {
    let cancelled = false
    fetch(withBase('/api/auth/status'))
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled && d.ok) setRegisterOpen(!d.data.hasUsers)
      })
      .catch(() => {
        /* 探测失败时保留注册表单 */
      })
    return () => {
      cancelled = true
    }
  }, [])

  if (user) return <Navigate to="/" replace />

  if (!registerOpen) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="auth-logo">
            <LogoWithText size={48} />
          </div>
          <h2 style={{ margin: '0 0 8px' }}>注册已关闭</h2>
          <p>系统已初始化，首个管理员已存在。请联系管理员开通账号并绑定班级。</p>
          <Link to="/login">返回登录</Link>
        </div>
      </div>
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await register(username.trim(), password, displayName.trim() || undefined)
      nav('/')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '注册失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={onSubmit}>
        <div className="auth-logo">
          <LogoWithText size={48} />
        </div>
        <p>仅允许创建首个管理员账号，教师请联系管理员开号</p>
        {error && <div className="error-text">{error}</div>}
        <div className="field">
          <label>用户名</label>
          <input value={username} onChange={(e) => setUsername(e.target.value)} required />
        </div>
        <div className="field">
          <label>显示名</label>
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </div>
        <div className="field">
          <label>密码（至少 6 位）</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
          />
        </div>
        <button className="btn-primary" style={{ width: '100%' }} disabled={loading}>
          {loading ? '提交中…' : '注册'}
        </button>
        <div className="auth-footer">
          已有账号？ <Link to="/login">登录</Link>
        </div>
      </form>
    </div>
  )
}
