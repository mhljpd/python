import type {
  AlertHit,
  DailyLog,
  EnrollmentStatus,
  LearningState,
  RadarScores,
  RuleMetrics,
  Student,
} from '../../types.js'

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

export function computeRadar(logs: DailyLog[]): RadarScores {
  const n = logs.length || 1
  const presentDays = logs.filter(
    (l) => l.attendance === '出勤' || l.attendance === '迟到',
  ).length
  const submitted = logs.filter((l) => l.homework === '已提交').length
  const lateHw = logs.filter((l) => l.homework === '迟交').length
  const scored = logs.filter((l) => l.hwScore != null)
  const homeworkScore = Math.round(((submitted + lateHw * 0.5) / n) * 100)
  // 无作业分数时不按 0 计入掌握度，改用作业完成度，避免误触发预警
  const mastery = scored.length
    ? Math.round(
        scored.reduce((a, l) => a + (l.hwScore as number), 0) / scored.length,
      )
    : homeworkScore
  const avgPerf = logs.length
    ? logs.reduce((a, l) => a + l.classPerf, 0) / logs.length
    : 0

  const half = Math.floor(logs.length / 2)
  const first = logs.slice(0, half)
  const second = logs.slice(half)
  const avgAct = (arr: DailyLog[]) =>
    arr.length ? arr.reduce((a, l) => a + l.activity, 0) / arr.length : 0
  const slope = avgAct(second) - avgAct(first)
  const progress = clamp(50 + slope * 1.8, 5, 98)

  return {
    attendance: Math.round((presentDays / n) * 100),
    homework: homeworkScore,
    participation: Math.round(avgPerf),
    mastery,
    progress: Math.round(progress),
  }
}

export function computeComposite(r: RadarScores): number {
  return Math.round(
    r.attendance * 0.25 +
      r.homework * 0.25 +
      r.participation * 0.2 +
      r.mastery * 0.2 +
      r.progress * 0.1,
  )
}

export function computeAlerts(logs: DailyLog[]): AlertHit[] {
  const recent3 = logs.slice(-3)
  const recent7 = logs.slice(-7)

  let consec = 0
  let maxConsec = 0
  for (const l of logs) {
    if (l.attendance === '缺勤') {
      consec++
      maxConsec = Math.max(maxConsec, consec)
    } else {
      consec = 0
    }
  }

  const hw7Rate = recent7.length
    ? recent7.filter((l) => l.homework === '已提交').length / recent7.length
    : 1
  const missHw2 =
    logs.length >= 2 && logs.slice(-2).every((l) => l.homework === '缺交')
  const abnormal3 = recent3.filter(
    (l) => l.attendance === '缺勤' || l.attendance === '请假',
  ).length

  return [
    {
      rule: '连续3天缺勤',
      hit: maxConsec >= 3,
      detail:
        maxConsec >= 3
          ? `近期出现连续 ${maxConsec} 天缺勤记录`
          : '近窗口内无连续缺勤情况',
    },
    {
      rule: '近7天作业完成率低于60%',
      hit: hw7Rate < 0.6,
      detail: `近7天作业完成率 ${Math.round(hw7Rate * 100)}%`,
    },
    {
      rule: '连续2次作业缺交',
      hit: missHw2,
      detail: missHw2 ? '最近两次作业均未提交' : '未触发连续缺交情况',
    },
    {
      rule: '近3天出勤异常（请假/缺勤）',
      hit: abnormal3 >= 2,
      detail: `近3天出勤异常 ${abnormal3} 次`,
    },
  ]
}

function enrollmentStateOverride(status: EnrollmentStatus): LearningState | null {
  if (status === '休学') return { level: '已暂停', color: 'gray' }
  if (status === '毕业') return { level: '已结班', color: 'gray' }
  if (status === '请假' || status === '退学') {
    return { level: '不考核', color: 'gray' }
  }
  return null
}

export function computeState(
  status: EnrollmentStatus,
  radar: RadarScores,
  alerts: AlertHit[],
): LearningState {
  const override = enrollmentStateOverride(status)
  if (override) return override

  const hits = alerts.filter((a) => a.hit).length
  const composite = computeComposite(radar)

  if (hits >= 2 || composite < 58) return { level: '流失风险', color: 'risk' }
  if (hits >= 1 || composite < 72) return { level: '预警', color: 'warn' }
  return { level: '正常', color: 'ok' }
}

export function runRuleEngine(student: Student, logs: DailyLog[]): RuleMetrics {
  // 无每日学习记录时不做风险判定，避免空数据被算成「流失风险」
  if (!logs.length) {
    return {
      radar: {
        attendance: 0,
        homework: 0,
        participation: 0,
        mastery: 0,
        progress: 0,
      },
      composite: 0,
      alerts: [
        {
          rule: '连续3天缺勤',
          hit: false,
          detail: '暂无每日学习记录，未评估',
        },
        {
          rule: '近7天作业完成率低于60%',
          hit: false,
          detail: '暂无每日学习记录，未评估',
        },
        {
          rule: '连续2次作业缺交',
          hit: false,
          detail: '暂无每日学习记录，未评估',
        },
        {
          rule: '近3天出勤异常（请假/缺勤）',
          hit: false,
          detail: '暂无每日学习记录，未评估',
        },
      ],
      state:
        enrollmentStateOverride(student.status) || {
          level: '正常',
          color: 'ok',
        },
    }
  }

  const radar = computeRadar(logs)
  const composite = computeComposite(radar)
  const alerts = computeAlerts(logs)
  const state = computeState(student.status, radar, alerts)
  return { radar, composite, alerts, state }
}

/** 根据出勤/作业/课堂表现估算活跃度 */
export function computeActivity(input: {
  attendance: DailyLog['attendance']
  homework: DailyLog['homework']
  classPerf: number
}): number {
  const { attendance, homework, classPerf } = input
  if (attendance === '缺勤') return 5
  const base =
    (attendance === '出勤' ? 40 : attendance === '迟到' ? 30 : 10) +
    (homework === '已提交' ? 30 : homework === '迟交' ? 15 : 0) +
    classPerf * 0.3
  return clamp(Math.round(base), 0, 100)
}
