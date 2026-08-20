import { api } from './client'
import type {
  AiProfile,
  CardRecord,
  CardRecordKind,
  DailyLog,
  Kpis,
  Role,
  RuleMetrics,
  Student,
  StudentDetail,
  StudentListItem,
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
  cooldownHours: number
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
    cooldownHours?: number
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
  students: (params: { q?: string; className?: string; status?: string }) => {
    const qs = new URLSearchParams()
    if (params.q) qs.set('q', params.q)
    if (params.className) qs.set('className', params.className)
    if (params.status) qs.set('status', params.status)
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
      durationMin?: number
      homework: string
      hwScore?: number | null
      classPerf?: number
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
  cardRecords: (id: string, kind?: CardRecordKind) => {
    const qs = kind ? `?kind=${kind}` : ''
    return api<CardRecord[]>(`/api/students/${id}/card-records${qs}`)
  },
  createCardRecord: (
    id: string,
    body: {
      kind: CardRecordKind
      recordTime: string
      location?: string
      participants?: string
      content: string
    },
  ) =>
    api<CardRecord>(`/api/students/${id}/card-records`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteCardRecord: (id: string, recordId: number) =>
    api(`/api/students/${id}/card-records/${recordId}`, { method: 'DELETE' }),
}
