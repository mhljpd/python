import type {
  CardRecord,
  DailyLog,
  RuleMetrics,
  StateEvent,
  Student,
  StudentAiContext,
} from '../../types.js'

export interface BuildContextInput {
  student: Student
  metrics: RuleMetrics
  logs: DailyLog[]
  stateHistory: StateEvent[]
  cardRecords?: CardRecord[]
  logWindow?: number
}

export function buildStudentAiContext(input: BuildContextInput): StudentAiContext {
  const { student, metrics, stateHistory } = input
  const window = input.logWindow ?? 21
  const recent = input.logs.slice(-window)
  const cards = (input.cardRecords || []).slice(0, 20)

  return {
    student: {
      id: student.id,
      name: student.name,
      className: student.className,
      status: student.status,
      enrollDate: student.enrollDate,
      note: student.note,
      tags: student.tags,
      education: student.education,
      major: student.major,
      contracted: student.contracted,
      contractFeedback: student.contractFeedback,
      survey: student.survey || undefined,
    },
    metrics: {
      state: metrics.state.level,
      alertsHit: metrics.alerts.filter((a) => a.hit).map((a) => a.rule),
      alertsDetail: metrics.alerts,
    },
    recentLogs: recent.map((l) => ({
      date: l.date,
      attendance: l.attendance,
      comment: l.comment,
    })),
    cardRecords: cards.map((c) => ({
      kind: c.kind === 'learning' ? '学习态度' : '学勤生活',
      recordTime: c.recordTime,
      content: c.content,
    })),
    stateHistory: stateHistory.map((h) => ({ date: h.date, text: h.text })),
    analyzedAt: new Date().toISOString(),
  }
}
