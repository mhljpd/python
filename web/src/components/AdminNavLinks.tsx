import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AiSettingsModal } from './AiSettingsModal'

/** Admin 顶栏导航 */
export function AdminNavLinks({
  active,
}: {
  active?: 'users' | 'classes' | 'workspace'
}) {
  const [showAiSettings, setShowAiSettings] = useState(false)

  return (
    <>
      <div className="top-actions" style={{ marginLeft: 'auto' }}>
        <Link
          className={`btn-ghost ${active === 'users' ? 'nav-active' : ''}`}
          to="/admin/users"
        >
          账号管理
        </Link>
        <Link
          className={`btn-ghost ${active === 'classes' ? 'nav-active' : ''}`}
          to="/admin/classes"
        >
          班级管理
        </Link>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => setShowAiSettings(true)}
        >
          分析配置
        </button>
        <Link className="btn-ghost" to="/">
          返回工作台
        </Link>
      </div>
      {showAiSettings && (
        <AiSettingsModal onClose={() => setShowAiSettings(false)} />
      )}
    </>
  )
}
