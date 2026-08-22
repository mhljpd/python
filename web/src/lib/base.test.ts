import { afterEach, describe, expect, it, vi } from 'vitest'
import { localYmd } from './date'

describe('localYmd', () => {
  it('按本地日历日输出 YYYY-MM-DD 并补零', () => {
    expect(localYmd(new Date(2026, 7, 8))).toBe('2026-08-08')
    expect(localYmd(new Date(2026, 0, 1))).toBe('2026-01-01')
  })

  it('本地深夜仍属当天，不变前一天', () => {
    expect(localYmd(new Date(2026, 7, 8, 23, 59, 59))).toBe('2026-08-08')
  })

  it('默认参数返回今天的日期串', () => {
    expect(localYmd()).toBe(localYmd(new Date()))
    expect(localYmd()).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('withBase', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  async function loadBase(baseUrl?: string) {
    vi.resetModules()
    if (baseUrl !== undefined) vi.stubEnv('BASE_URL', baseUrl)
    return import('./base')
  }

  it('默认前缀为 / 时路径原样返回', async () => {
    const { withBase } = await loadBase()
    expect(withBase('/api/auth/login')).toBe('/api/auth/login')
  })

  it('路径缺少开头斜杠时自动补全', async () => {
    const { withBase } = await loadBase()
    expect(withBase('api/auth/login')).toBe('/api/auth/login')
  })

  it('带部署前缀时拼接前缀', async () => {
    const { withBase } = await loadBase('/xuejika/')
    expect(withBase('/api/auth/login')).toBe('/xuejika/api/auth/login')
  })

  it('前缀无尾斜杠时也能正确拼接', async () => {
    const { withBase } = await loadBase('/xuejika')
    expect(withBase('/survey/abc')).toBe('/xuejika/survey/abc')
  })
})
