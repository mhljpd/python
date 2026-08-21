import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { AiSettingsModal } from './AiSettingsModal'

/** 顶栏「设置」下拉：管理入口统一收拢（账号/班级/分析配置仅管理员，问卷收集管理员与班主任） */
export function AdminNavLinks({
  active,
  showBack = true,
}: {
  active?: 'users' | 'classes' | 'workspace' | 'survey'
  showBack?: boolean
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [showAiSettings, setShowAiSettings] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const isAdmin = user?.role === 'admin'
  const canSurvey = isAdmin || user?.role === 'homeroom'

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  // 没有任何可展示项时（如讲师/助教在工作台），不渲染设置入口
  const hasItems = showBack || isAdmin || canSurvey
  if (!hasItems) return null

  function go(path: string) {
    setOpen(false)
    navigate(path)
  }

  return (
    <div className="settings-menu" ref={ref}>
      <button
        type="button"
        className={`btn-ghost ${open ? 'nav-active' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="管理设置"
      >
        ⚙ 设置
      </button>
      {open && (
        <div className="user-dropdown" role="menu">
          {showBack && (
            <div
              className={`user-dropdown-item ${active === 'workspace' ? 'active' : ''}`}
              role="menuitem"
              onClick={() => go('/')}
            >
              返回工作台
            </div>
          )}
          {isAdmin && (
            <div
              className={`user-dropdown-item ${active === 'users' ? 'active' : ''}`}
              role="menuitem"
              onClick={() => go('/admin/users')}
            >
              账号管理
            </div>
          )}
          {isAdmin && (
            <div
              className={`user-dropdown-item ${active === 'classes' ? 'active' : ''}`}
              role="menuitem"
              onClick={() => go('/admin/classes')}
            >
              班级管理
            </div>
          )}
          {isAdmin && (
            <div
              className="user-dropdown-item"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                setShowAiSettings(true)
              }}
            >
              分析配置
            </div>
          )}
          {canSurvey && (
            <div
              className={`user-dropdown-item ${active === 'survey' ? 'active' : ''}`}
              role="menuitem"
              onClick={() => go('/survey/collect')}
            >
              问卷收集
            </div>
          )}
        </div>
      )}
      {showAiSettings && (
        <AiSettingsModal onClose={() => setShowAiSettings(false)} />
      )}
    </div>
  )
}
