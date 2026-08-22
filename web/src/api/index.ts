import { api, ApiError, getToken } from './client'
import { withBase } from '../lib/base'
import type {
  AiProfile,
  CardRecord,
  CardRecordKind,
  ClassAnalysisRecord,
  ClassAnalysisSnapshot,
  DailyLog,
  Kpis,
  PaginatedCardRecords,
  Role,
  RuleMetrics,
  Student,
  StudentDetail,
  StudentListItem,
  SurveyFormMeta,
  SurveySubmission,
  User,
} from '../types'

export const authApi = {
  login: (username: string, password: string) =>
    api<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  register: (username: string, password: string, displayName?: string) =>
    api<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, displayName }),
    }),
  me: () => api<User>('/api/auth/me'),
  changePassword: (oldPassword: string, newPassword: string) =>
    api('/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify({ oldPassword, newPassword }),
    }),
}

export const usersApi = {
  list: () => api<User[]>('/api/users'),
  create: (body: {
    username: string
    password: string
    displayName?: string
    role?: Role
    classes?: string[]
  }) =>
    api<User>('/api/users', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  patch: (id: string, body: { classes?: string[]; displayName?: string }) =>
    api<User>(`/api/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
}

export type ClassManageItem = {
  id: string
  name: string
  status: 'active' | 'disabled'
  createdAt: string
  studentCount: number
}

export const classesApi = {
  list: () => api<string[]>('/api/classes'),
  manage: () => api<ClassManageItem[]>('/api/classes/manage'),
  create: (name: string) =>
    api<{ id: string; name: string; status: string }>('/api/classes', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  patch: (id: string, body: { name?: string; status?: 'active' | 'disabled' }) =>
    api(`/api/classes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  remove: (id: string) =>
    api(`/api/classes/${id}`, { method: 'DELETE' }),
}

export type AiSettings = {
  mode: 'live' | 'mock'
  source: 'db' | 'env'
  baseUrl: string
  model: string
  hasApiKey: boolean
  apiKeyMasked: string
  protocol: string
  endpoint: string
  presets: Array<{
    id: string
    label: string
    baseUrl: string
    model: string
  }>
}

export const settingsApi = {
  getAi: () => api<AiSettings>('/api/settings/ai'),
  saveAi: (body: {
    apiKey?: string
    baseUrl?: string
    model?: string
    clearApiKey?: boolean
  }) =>
    api<Omit<AiSettings, 'presets' | 'protocol' | 'endpoint'>>('/api/settings/ai', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  testAi: () =>
    api<{ model: string; preview: string }>('/api/settings/ai/test', {
      method: 'POST',
    }),
}

export const dataApi = {
  kpis: (className?: string) =>
    api<Kpis>(`/api/kpis${className ? `?className=${encodeURIComponent(className)}` : ''}`),
  /** 下拉班级：教师仅自己的班 */
  classes: () => classesApi.list(),
  students: (params: { q?: string; className?: string; state?: string }) => {
    const qs = new URLSearchParams()
    if (params.q) qs.set('q', params.q)
    if (params.className) qs.set('className', params.className)
    if (params.state) qs.set('state', params.state)
    const s = qs.toString()
    return api<StudentListItem[]>(`/api/students${s ? `?${s}` : ''}`)
  },
  student: (id: string) => api<StudentDetail>(`/api/students/${id}`),
  createStudent: (body: Partial<Student>) =>
    api<Student>('/api/students', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  patchStudent: (id: string, body: Partial<Student>) =>
    api<Student>(`/api/students/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteStudent: (id: string) =>
    api<{ deleted: boolean }>(`/api/students/${id}`, { method: 'DELETE' }),
  logs: (id: string, days = 21) =>
    api<DailyLog[]>(`/api/students/${id}/logs?days=${days}`),
  upsertLog: (
    id: string,
    date: string,
    body: {
      attendance: string
      comment?: string
    },
  ) =>
    api<{
      log: DailyLog
      metrics: RuleMetrics
      ai: AiProfile | null
      aiStatus: 'ok' | 'skipped' | 'failed'
    }>(`/api/students/${id}/logs/${date}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  analyze: (id: string) =>
    api<AiProfile>(`/api/students/${id}/analyze`, { method: 'POST' }),
  setLearningState: (id: string, level: string) =>
    api<{ level: string; color: string }>(`/api/students/${id}/learning-state`, {
      method: 'PATCH',
      body: JSON.stringify({ level }),
    }),
  analyzeBatch: (className?: string, runId?: string) =>
    api<{
      runId: string
      total: number
      succeeded: number
      failed: number
      risky: Array<{ id: string; name: string; level: string }>
      cancelled: boolean
      snapshot: ClassAnalysisSnapshot
    }>('/api/students/analyze-batch', {
      method: 'POST',
      body: JSON.stringify({ className: className || '', runId: runId || '' }),
    }),
  cancelAnalyzeBatch: (runId: string) =>
    api<{ cancelled: boolean }>('/api/students/analyze-batch/cancel', {
      method: 'POST',
      body: JSON.stringify({ runId }),
    }),
  classAnalyses: (className: string, limit = 20) =>
    api<ClassAnalysisRecord[]>(`/api/classes/${encodeURIComponent(className)}/analyses?limit=${limit}`),
  cardRecords: (id: string, kind?: CardRecordKind, page = 1, pageSize = 10) => {
    const qs = kind ? `?kind=${kind}&page=${page}&pageSize=${pageSize}` : `?page=${page}&pageSize=${pageSize}`
    return api<PaginatedCardRecords>(`/api/students/${id}/card-records${qs}`)
  },
  createCardRecord: (
    id: string,
    body: {
      kind: CardRecordKind
      recordTime: string
      location?: string
      participants?: string
      content: string
      recorderType?: string
    },
  ) =>
    api<CardRecord>(`/api/students/${id}/card-records`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteCardRecord: (id: string, recordId: number) =>
    api(`/api/students/${id}/card-records/${recordId}`, { method: 'DELETE' }),
  importStudents: (file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return api<{ className: string; imported: number; skipped: number; errors: Array<{ row: number; name: string; error: string }> }>(
      '/api/students/import',
      { method: 'POST', body: fd },
    )
  },
}

/** 内置问卷模块 API（公开页与合并均走这里） */
export const surveyApi = {
  /** 公开：获取表单定义。className=班级名，sign=签名（防篡改校验，可空以兼容旧链接） */
  getForm: (className: string, sign = '') => {
    const qs = sign ? `?s=${encodeURIComponent(sign)}` : ''
    return api<SurveyFormMeta>(`/api/survey/class/${encodeURIComponent(className)}${qs}`)
  },
  /** 公开：提交答卷 */
  submit: (className: string, sign: string, data: Record<string, unknown>) =>
    api<{ id: number; message: string }>('/api/survey/submit', {
      method: 'POST',
      body: JSON.stringify({ className, sign, data }),
    }),
  /** 管理端：答卷列表 */
  submissions: (params: { className?: string; status?: 'pending' | 'merged' }) => {
    const qs = new URLSearchParams()
    if (params.className) qs.set('className', params.className)
    if (params.status) qs.set('status', params.status)
    const s = qs.toString()
    return api<SurveySubmission[]>(`/api/survey/submissions${s ? `?${s}` : ''}`)
  },
  /** 管理端：生成班级问卷公开链接（返回签名，前端用「班级名 + 签名」拼短 URL） */
  classLink: (className: string) =>
    api<{ className: string; sign: string }>(`/api/survey/link/${encodeURIComponent(className)}`),
  /** 管理端：获取表单定义 */
  definition: () => api<SurveyFormMeta>('/api/survey/definition'),
  /** 管理端：合并到学籍 */
  merge: (id: number) =>
    api<{ merged: boolean; studentId: string; message: string }>(
      `/api/survey/submissions/${id}/merge`,
      { method: 'POST' },
    ),
  /** 管理端：删除答卷 */
  remove: (id: number) =>
    api<{ deleted: boolean }>(`/api/survey/submissions/${id}`, { method: 'DELETE' }),
  /** 管理端：按班级导出答卷 Excel（浏览器下载文件） */
  exportExcel: async (className?: string) => {
    const qs = className ? `?className=${encodeURIComponent(className)}` : ''
    const headers: Record<string, string> = {}
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`
    const res = await fetch(withBase(`/api/survey/export${qs}`), { headers })
    if (!res.ok) {
      const json = (await res.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null
      throw new ApiError(res.status, 'EXPORT_FAILED', json?.error?.message || '导出失败')
    }
    const blob = await res.blob()
    // 从 Content-Disposition 解析服务端文件名（filename*=UTF-8''）
    const cd = res.headers.get('Content-Disposition') || ''
    const m = cd.match(/filename\*=UTF-8''([^;]+)/)
    const filename = m ? decodeURIComponent(m[1]) : `问卷答卷_${className || '全部班级'}.xlsx`
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },
}
