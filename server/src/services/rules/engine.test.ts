import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { DailyLog } from '../../types.js'
import {
  computeAlerts,
  computeContractRisk,
  initialLearningStateFromImport,
  learningStateColor,
  runRuleEngine,
} from './engine.js'

test('已签约导入为正常', () => {
  const s = initialLearningStateFromImport({ contracted: '是' })
  assert.equal(s.level, '正常')
  assert.equal(s.color, 'ok')
})

test('未签约导入为试听', () => {
  assert.equal(initialLearningStateFromImport({ contracted: '否' }).level, '试听')
  assert.equal(initialLearningStateFromImport({ contracted: '' }).level, '试听')
  assert.equal(initialLearningStateFromImport({ contracted: undefined }).level, '试听')
})

/* ---------- computeContractRisk：试听期 = 入学起 7 个日历日，第 8 天（日期差 ≥ 7）起标风险 ---------- */

const NOW = new Date('2026-08-08T10:00:00')

test('已签约学生不标流失风险', () => {
  const r = computeContractRisk({ contracted: '是', enrollDate: '2026-08-01', now: NOW })
  assert.equal(r.risk, false)
  assert.equal(r.daysEnrolled, 0)
})

test('未签约在试听期内（日期差 6）不标风险', () => {
  const r = computeContractRisk({ contracted: '否', enrollDate: '2026-08-02', now: NOW })
  assert.equal(r.risk, false)
  assert.equal(r.daysEnrolled, 6)
})

test('未签约入学满 7 天（第 8 天，日期差 7）起标流失风险', () => {
  const r = computeContractRisk({ contracted: '否', enrollDate: '2026-08-01', now: NOW })
  assert.equal(r.risk, true)
  assert.equal(r.daysEnrolled, 7)
})

test('未签约无入学日期视为试听期不标风险', () => {
  const r = computeContractRisk({ contracted: '否', enrollDate: null, now: NOW })
  assert.equal(r.risk, false)
  assert.equal(r.daysEnrolled, 0)
})

test('非法入学日期按 0 天处理不标风险', () => {
  const r = computeContractRisk({ contracted: '否', enrollDate: 'not-a-date', now: NOW })
  assert.equal(r.risk, false)
  assert.equal(r.daysEnrolled, 0)
})

/* ---------- computeAlerts / runRuleEngine 特征测试（重构前固化现有行为） ---------- */

function log(attendance: DailyLog['attendance'], date = '2026-08-01'): DailyLog {
  return { studentId: 's1', date, weekday: '六', attendance, comment: '', activity: 0 }
}

test('连续 3 天缺勤命中连续缺勤规则', () => {
  const alerts = computeAlerts([log('出勤'), log('缺勤'), log('缺勤'), log('缺勤')])
  assert.equal(alerts[0].hit, true)
})

test('仅 2 天连续缺勤不命中连续缺勤规则', () => {
  const alerts = computeAlerts([log('缺勤'), log('缺勤')])
  assert.equal(alerts[0].hit, false)
})

test('不连续缺勤不命中连续缺勤规则', () => {
  const alerts = computeAlerts([log('缺勤'), log('出勤'), log('缺勤')])
  assert.equal(alerts[0].hit, false)
})

test('历史连续缺勤计入全窗口连续规则但异常仅看近 3 天', () => {
  const alerts = computeAlerts([
    log('缺勤'),
    log('缺勤'),
    log('缺勤'),
    log('出勤'),
    log('出勤'),
  ])
  assert.equal(alerts[0].hit, true)
  assert.equal(alerts[1].hit, false)
})

test('近 3 天 2 次请假/缺勤命中出勤异常规则', () => {
  const alerts = computeAlerts([log('出勤'), log('请假'), log('缺勤')])
  assert.equal(alerts[1].hit, true)
})

test('更早的异常不计入近 3 天窗口', () => {
  const alerts = computeAlerts([log('缺勤'), log('请假'), log('出勤'), log('出勤')])
  assert.equal(alerts[1].hit, false)
})

test('无每日记录时不做风险判定', () => {
  const { alerts } = runRuleEngine([])
  assert.equal(alerts.length, 2)
  assert.ok(alerts.every((a) => a.hit === false))
  assert.ok(alerts.every((a) => a.detail.includes('暂无每日学习记录')))
})

test('有记录时保留手动学习状态', () => {
  const { state } = runRuleEngine([log('出勤')], { level: '试听', color: 'ok' })
  assert.equal(state.level, '试听')
})

test('状态缺失时默认正常', () => {
  const { state } = runRuleEngine([log('出勤')])
  assert.equal(state.level, '正常')
  assert.equal(state.color, 'ok')
})

/* ---------- 休学为合法学习状态（业务枚举：正常/试听/流失/休学/毕业） ---------- */

test('休学为合法状态，规则引擎保留不被重置', () => {
  const { state } = runRuleEngine([log('出勤')], { level: '休学', color: 'gray' })
  assert.equal(state.level, '休学')
  assert.equal(state.color, 'gray')
})

test('休学展示色为 gray', () => {
  assert.equal(learningStateColor('休学'), 'gray')
})
