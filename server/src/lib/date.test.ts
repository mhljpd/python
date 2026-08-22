import { test } from 'node:test'
import assert from 'node:assert/strict'
import { localYmd } from './date.js'

test('按本地日历日输出 YYYY-MM-DD 并补零', () => {
  assert.equal(localYmd(new Date(2026, 7, 8)), '2026-08-08')
  assert.equal(localYmd(new Date(2026, 0, 1)), '2026-01-01')
  assert.equal(localYmd(new Date(2026, 11, 31)), '2026-12-31')
})

test('本地深夜仍属当天，不变前一天', () => {
  assert.equal(localYmd(new Date(2026, 7, 8, 23, 59, 59)), '2026-08-08')
})

test('默认参数返回今天的日期串', () => {
  const now = new Date()
  assert.equal(localYmd(), localYmd(now))
  assert.match(localYmd(), /^\d{4}-\d{2}-\d{2}$/)
})
