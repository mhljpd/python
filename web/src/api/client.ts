import { withBase } from '../lib/base'

const TOKEN_KEY = 'wenjuan_token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  code: string
  status: number
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export async function api<T>(
  path: string,
  opts: RequestInit = {},
): Promise<T> {
  const headers = new Headers(opts.headers)
  const isFormData = opts.body instanceof FormData
  if (!isFormData && !headers.has('Content-Type') && opts.body) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const res = await fetch(withBase(path), { ...opts, headers })
  const json = (await res.json()) as {
    ok: boolean
    data?: T
    error?: { code: string; message: string }
  }

  if (!res.ok || !json.ok) {
    throw new ApiError(
      res.status,
      json.error?.code || 'ERROR',
      json.error?.message || '请求失败',
    )
  }
  return json.data as T
}
