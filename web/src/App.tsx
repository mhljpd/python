import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import { ToastProvider } from './components/Toast'
import { ThemeProvider } from './theme/ThemeContext'
import { AdminClassesPage } from './pages/AdminClassesPage'
import { AdminUsersPage } from './pages/AdminUsersPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { WorkspacePage } from './pages/WorkspacePage'
import { SurveyPage } from './pages/SurveyPage'
import { SurveyCollectPage } from './pages/SurveyCollectPage'
import { AppLayout } from './components/AppLayout'

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="auth-page">
        <div className="auth-card">加载中…</div>
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  return children
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="auth-page">
        <div className="auth-card">加载中…</div>
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'admin') return <Navigate to="/" replace />
  return children
}

function RequireRole({
  children,
  roles,
}: {
  children: React.ReactNode
  roles: Array<'admin' | 'homeroom' | 'lecturer' | 'assistant'>
}) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="auth-page">
        <div className="auth-card">加载中…</div>
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (!roles.includes(user.role as never)) return <Navigate to="/" replace />
  return children
}

function WithAppLayout({ children }: { children: React.ReactNode }) {
  return <AppLayout>{children}</AppLayout>
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route
          path="/survey/collect"
          element={
            <RequireRole roles={['admin', 'homeroom']}>
              <WithAppLayout>
                <SurveyCollectPage />
              </WithAppLayout>
            </RequireRole>
          }
        />
        <Route path="/survey/:token" element={<SurveyPage />} />
        <Route
          path="/"
          element={
            <RequireAuth>
              <WithAppLayout>
                <WorkspacePage />
              </WithAppLayout>
            </RequireAuth>
          }
        />
        <Route
          path="/admin/users"
          element={
            <RequireAdmin>
              <WithAppLayout>
                <AdminUsersPage />
              </WithAppLayout>
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/classes"
          element={
            <RequireAdmin>
              <WithAppLayout>
                <AdminClassesPage />
              </WithAppLayout>
            </RequireAdmin>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </ThemeProvider>
  )
}
