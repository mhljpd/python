import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Menu,
  X,
  UsersRound,
  GraduationCap,
  ClipboardList,
  BrainCircuit,
  Sun,
  Moon,
  KeyRound,
  LogOut,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ROLE_LABELS } from '../types'
import { useTheme } from '../theme/ThemeContext'
import { AiSettingsModal } from './AiSettingsModal'
import { ChangePasswordModal } from './ChangePasswordModal'
import { Logo, LogoWithText } from './Logo'

type NavItem =
  | {
      key: string
      label: string
      icon: React.ComponentType<{ size?: number; className?: string }>
      to: string
      end?: boolean
      roles?: Array<'admin' | 'homeroom' | 'lecturer' | 'assistant'>
    }
  | {
      key: 'ai-settings'
      label: string
      icon: React.ComponentType<{ size?: number; className?: string }>
      action: 'open-ai-settings'
      roles?: Array<'admin'>
    }

const ALL_ITEMS: NavItem[] = [
  {
    key: 'workspace',
    label: '工作台',
    icon: UsersRound,
    to: '/',
    end: true,
  },
  {
    key: 'survey',
    label: '问卷收集',
    icon: ClipboardList,
    to: '/survey/collect',
    roles: ['admin', 'homeroom'],
  },
  {
    key: 'users',
    label: '账号管理',
    icon: GraduationCap,
    to: '/admin/users',
    roles: ['admin'],
  },
  {
    key: 'classes',
    label: '班级管理',
    icon: GraduationCap,
    to: '/admin/classes',
    roles: ['admin'],
  },
  {
    key: 'ai-settings',
    label: '分析配置',
    icon: BrainCircuit,
    action: 'open-ai-settings',
    roles: ['admin'],
  },
]

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth()
  const { resolved, toggle } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()

  const [collapsed, setCollapsed] = useState(() => {
    const saved = localStorage.getItem('app-sidebar-collapsed')
    return saved === '1'
  })
  const [mobileOpen, setMobileOpen] = useState(false)
  const [showAiSettings, setShowAiSettings] = useState(false)
  const [showChangePassword, setShowChangePassword] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    localStorage.setItem('app-sidebar-collapsed', collapsed ? '1' : '0')
  }, [collapsed])

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(e.target as Node)
      ) {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  // 移动端路由切换后自动关掉抽屉
  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const isAdmin = user?.role === 'admin'
  const canSurvey = isAdmin || user?.role === 'homeroom'

  const visibleItems = useMemo(
    () =>
      ALL_ITEMS.filter((it) => {
        if (!it.roles) return true
        if (!user?.role) return false
        return it.roles.includes(user.role as never)
      }),
    [user?.role, canSurvey, isAdmin],
  )

  function handleNavAction(it: NavItem) {
    if (it.key === 'ai-settings') {
      setShowAiSettings(true)
      return
    }
    if ('to' in it) {
      navigate(it.to)
    }
  }

  return (
    <div className="app-shell">
      {/* 移动端遮罩 */}
      {mobileOpen && (
        <div
          className="app-sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      )}

      {/* 左侧侧边栏（桌面常驻，移动端抽屉） */}
      <aside
        className={`app-sidebar ${collapsed ? 'is-collapsed' : ''} ${
          mobileOpen ? 'is-mobile-open' : ''
        }`}
      >
        <div className="app-sidebar-brand">
          <div className="app-sidebar-logo">
            {collapsed ? (
              <Logo size={30} />
            ) : (
              <LogoWithText size={30} />
            )}
          </div>
          <button
            type="button"
            className="app-sidebar-close"
            onClick={() => setMobileOpen(false)}
            aria-label="关闭菜单"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="app-sidebar-nav" aria-label="主导航">
          {visibleItems.map((it) => {
            const Icon = it.icon
            const content = (
              <>
                <Icon size={18} className="ico" />
                {!collapsed && <span className="lbl">{it.label}</span>}
              </>
            )
            if ('action' in it) {
              return (
                <button
                  type="button"
                  key={it.key}
                  className={`app-nav-item ${
                    showAiSettings ? 'active' : ''
                  }`}
                  onClick={() => handleNavAction(it)}
                  title={collapsed ? it.label : undefined}
                >
                  {content}
                </button>
              )
            }
            return (
              <NavLink
                key={it.key}
                to={it.to}
                end={it.end}
                className={({ isActive: a }) =>
                  `app-nav-item ${a ? 'active' : ''}`
                }
                onClick={() => setMobileOpen(false)}
                title={collapsed ? it.label : undefined}
              >
                {content}
              </NavLink>
            )
          })}
        </nav>

        <div className="app-sidebar-footer">
          <button
            type="button"
            className="app-sidebar-toggle"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
            title={collapsed ? '展开侧边栏' : '收起侧边栏'}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            {!collapsed && <span className="lbl">收起</span>}
          </button>
        </div>
      </aside>

      {/* 主区 + 顶栏 */}
      <div className="app-main">
        <header className="app-header">
          <div className="app-header-left">
            <button
              type="button"
              className="btn-ghost app-header-menu"
              onClick={() => setMobileOpen(true)}
              aria-label="打开菜单"
              title="菜单"
            >
              <Menu size={18} />
            </button>
            <div className="app-header-brand-mobile">
              <Logo size={26} />
            </div>
          </div>
          <div className="app-header-spacer" />
          <div className="app-header-actions">
            <button
              type="button"
              className="btn-ghost theme-toggle"
              onClick={toggle}
              aria-label={resolved === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
              title={resolved === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
            >
              {resolved === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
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
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  aria-hidden
                  className={userMenuOpen ? 'chevron open' : 'chevron'}
                >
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
                  <div
                    className="user-dropdown-item"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false)
                      setShowChangePassword(true)
                    }}
                  >
                    <KeyRound size={16} />
                    修改密码
                  </div>
                  <div
                    className="user-dropdown-item danger"
                    role="menuitem"
                    onClick={() => {
                      setUserMenuOpen(false)
                      logout()
                    }}
                  >
                    <LogOut size={16} />
                    退出登录
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="app-content">{children}</main>
      </div>

      {showAiSettings && (
        <AiSettingsModal onClose={() => setShowAiSettings(false)} />
      )}
      {showChangePassword && (
        <ChangePasswordModal onClose={() => setShowChangePassword(false)} />
      )}
    </div>
  )
}
