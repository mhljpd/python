export type Role = 'admin' | 'homeroom' | 'instructor' | 'assistant'

export const ROLE_LABELS: Record<Role, string> = {
  admin: '管理员',
  homeroom: '班主任',
  instructor: '讲师',
  assistant: '助教',
}

export function roleNeedsClasses(role: Role): boolean {
  return role !== 'admin'
}

export interface User {
  id: string
  username: string
  displayName: string
  role: Role
  classes: string[]
}

export type EnrollmentStatus = '在读' | '请假' | '休学' | '毕业' | '退学'
export type LearningStateLevel =
  | '正常'
  | '预警'
  | '流失风险'
  | '已暂停'
  | '已结班'
  | '不考核'

export interface Student {
  id: string
  name: string
  gender: '男' | '女'
  age: number
  className: string
  enrollDate: string
  status: EnrollmentStatus
  phone?: string
  note?: string
  education?: string
  major?: string
  graduationDate?: string
  leaveClassDate?: string
  contractFeedback?: string
  contracted?: '' | '是' | '否'
  contractDate?: string
  notContractReason?: string
  tags: string[]
  personality?: { type: string; motivation: string; communication: string }
}

export type CardRecordKind = 'learning' | 'life'

export interface CardRecord {
  id: number
  studentId: string
  kind: CardRecordKind
  recordTime: string
  location: string
  participants: string
  content: string
  createdAt: string
  createdBy?: string
}

export interface RadarScores {
  attendance: number
  homework: number
  participation: number
  mastery: number
  progress: number
}

export interface AlertHit {
  rule: string
  hit: boolean
  detail: string
}

export interface RuleMetrics {
  radar: RadarScores
  composite: number
  alerts: AlertHit[]
  state: { level: LearningStateLevel; color: string }
}

export type Attendance = '出勤' | '迟到' | '请假' | '缺勤'
export type HomeworkStatus = '已提交' | '迟交' | '缺交'

export interface DailyLog {
  studentId: string
  date: string
  weekday: string
  attendance: Attendance
  durationMin: number
  homework: HomeworkStatus
  hwScore: number | null
  classPerf: number
  comment: string
  activity: number
}

export interface AiProfile {
  id?: number
  studentId: string
  summary: string
  behaviorTags: string[]
  learnerType: string
  communicationTips: string
  parentEngagementAdvice: string
  riskNarrative: string
  suggestedActions: string[]
  confidence: 'high' | 'medium' | 'low'
  model: string
  promptVersion: string
  createdAt: string
}

export interface StateEvent {
  studentId: string
  date: string
  text: string
  fromLevel?: string
  toLevel?: string
}

export interface StudentListItem {
  student: Pick<
    Student,
    'id' | 'name' | 'gender' | 'age' | 'className' | 'enrollDate' | 'status' | 'tags'
  >
  metrics: RuleMetrics | null
}

export interface StudentDetail {
  student: Student
  metrics: RuleMetrics | null
  aiProfile: AiProfile | null
  stateEvents: StateEvent[]
}

export interface Kpis {
  total: number
  active: number
  warnRisk: number
  onLeave: number
}
