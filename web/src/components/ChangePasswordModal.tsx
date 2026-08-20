import { useState, type FormEvent } from 'react'
import { Portal } from './Portal'
import { authApi } from '../api'
import { ApiError } from '../api/client'
import { useModalFocus } from '../hooks/useModalFocus'
import { useToast } from './Toast'

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const modalRef = useModalFocus<HTMLDivElement>()
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (newPassword !== confirm) {
      toast.error('两次输入的新密码不一致')
      return
    }
    setLoading(true)
    try {
      await authApi.changePassword(oldPassword, newPassword)
      toast.success('密码已修改，下次登录请使用新密码')
      setOldPassword('')
      setNewPassword('')
      setConfirm('')
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '修改失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Portal>
      <div ref={modalRef} className="modal-backdrop" onClick={onClose}>
      <form
        className="modal"
        style={{ width: 'min(420px, 100%)' }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={onSubmit}
      >
        <h2>修改密码</h2>
        <div className="field">
          <label>原密码 *</label>
          <input
            type="password"
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
            required
            autoFocus
          />
        </div>
        <div className="field">
          <label>新密码（至少 6 位）*</label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={6}
          />
        </div>
        <div className="field">
          <label>确认新密码 *</label>
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            minLength={6}
          />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>
            关闭
          </button>
          <button className="btn-primary" disabled={loading}>
            {loading ? '提交中…' : '修改密码'}
          </button>
        </div>
      </form>
    </div>
    </Portal>
  )
}
