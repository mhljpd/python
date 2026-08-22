import type {
  AlertHit,
  DailyLog,
  LearningState,
  LearningStateLevel,
  RuleMetrics,
} from '../../types.js'

const ALLOWED_STATES: LearningStateLevel[] = ['试听', '正常', '流失', '毕业', '休学']

/** 学习状态手动标记；level -> 展示色 */
export function learningStateColor(level: LearningStateLevel): LearningState['color'] {
  switch (level) {
    case '正常':
    case '试听':
      return 'ok'
    case '流失':
      return 'risk'
    case '毕业':
      return 'accent'
    case '休学':
      return 'gray'
    default:
      return 'gray'
  }
}

/** 导入/建档时的初始学习状态：已签约→正常，否则试听 */
export function initialLearningStateFromImport(input: {
  contracted?: string | null
}): LearningState {
  const level: LearningStateLevel = input.contracted === '是' ? '正常' : '试听'
  return { level, color: learningStateColor(level) }
}

/** 独立于学习状态之外的「签约流失风险」判定（不覆盖手动学习状态） */
export function computeContractRisk(input: {
  contracted: string | null | undefined
  enrollDate: string | null | undefined
  now?: Date
}): { risk: boolean; daysEnrolled: number } {
  const now = input.now ?? new Date()
  // 已签约 → 无流失风险
  if (input.contracted === '是') {
    return { risk: false, daysEnrolled: 0 }
  }
  // 计算入学至今的天数
  let days = 0
  if (input.enrollDate) {
    const e = new Date(input.enrollDate + 'T00:00:00')
    if (!Number.isNaN(e.getTime())) {
      days = Math.floor((now.getTime() - e.getTime()) / 86400000)
    }
  }
  // 未签约且入学满 7 天（试听期 = 入学起 7 个日历日，第 8 天起）→ 流失风险；试听期内不标风险
  return { risk: days >= 7, daysEnrolled: days }
}

export function computeAlerts(logs: DailyLog[]): AlertHit[] {
  const recent3 = logs.slice(-3)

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
      rule: '近3天出勤异常（请假/缺勤）',
      hit: abnormal3 >= 2,
      detail: `近3天出勤异常 ${abnormal3} 次`,
    },
  ]
}

// 学习状态为手动标记：不再根据出勤预警自动判定流失
export function computeState(
  currentState?: LearningState | null,
): LearningState {
  if (currentState && ALLOWED_STATES.includes(currentState.level)) {
    return currentState
  }
  return { level: '正常', color: 'ok' }
}

export function runRuleEngine(
  logs: DailyLog[],
  currentState?: LearningState | null,
): RuleMetrics {
  // 无每日学习记录时不做风险判定，避免空数据被算成「流失风险」
  if (!logs.length) {
    return {
      alerts: [
        {
          rule: '连续3天缺勤',
          hit: false,
          detail: '暂无每日学习记录，未评估',
        },
        {
          rule: '近3天出勤异常（请假/缺勤）',
          hit: false,
          detail: '暂无每日学习记录，未评估',
        },
      ],
      state: computeState(currentState),
    }
  }

  const alerts = computeAlerts(logs)
  const state = computeState(currentState)
  return { alerts, state }
}

/** 根据出勤估算活跃度（作业/课堂已不再采集，仅看出勤） */
export function computeActivity(input: {
  attendance: DailyLog['attendance']
}): number {
  const { attendance } = input
  if (attendance === '缺勤') return 5
  if (attendance === '出勤') return 70
  if (attendance === '迟到') return 60
  return 40
}
