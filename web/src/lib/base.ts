/** Vite BASE_URL，始终带尾斜杠：'/' 或 '/xuejika/' */
export const BASE_URL = import.meta.env.BASE_URL || '/'

/** 把站内路径接到部署前缀上。path 以 / 开头，如 /api/auth/login、/survey/xxx */
export function withBase(path: string) {
  const p = path.startsWith('/') ? path : `/${path}`
  if (BASE_URL === '/') return p
  return `${BASE_URL.replace(/\/$/, '')}${p}`
}

export function absoluteAppUrl(path: string) {
  return `${window.location.origin}${withBase(path)}`
}
