export type Role = 'admin' | 'homeroom' | 'instructor' | 'assistant'

export const ROLE_LABELS: Record<Role, string> = {
  admin: '管理员',
  homeroom: '班主任',
  instructor: '讲师',
  assistant: '助教',
}

/** 需要绑定班级的角色 */
export function roleNeedsClasses(role: Role): boolean {
  return role !== 'admin'
}
export type EnrollmentStatus = '在读' | '请假' | '休学' | '毕业' | '退学'
export type LearningStateLevel =
  | '正常'
  | '预警'
  | '流失风险'
  | '已暂停'
  | '已结班'
  | '不考核'
export type Attendance = '出勤' | '迟到' | '请假' | '缺勤'
export type HomeworkStatus = '已提交' | '迟交' | '缺交'

export interface UserPublic {
  id: string
  username: string
  displayName: string
  role: Role
  classes: string[]
}

export interface Student {
  id: string
  name: string
  gender: '男' | '女'
  age: number
  className: string
  /** 试听进班时间（学籍卡） */
  enrollDate: string
  status: EnrollmentStatus
  phone?: string
  /** 特殊备注情况（学籍卡） */
  note?: string
  /** 学历 */
  education?: string
  /** 专业 */
  major?: string
  /** 毕业时间 */
  graduationDate?: string
  /** 离开班级时间 */
  leaveClassDate?: string
  /** 签约意向沟通及问题反馈 */
  contractFeedback?: string
  /** 是否签约：是 / 否 / 空 */
  contracted?: '' | '是' | '否'
  /** 签约日期 */
  contractDate?: string
  /** 未签约原因 */
  notContractReason?: string
  tags: string[]
  personality?: {
    type: string
    motivation: string
    communication: string
  }
}

/** 学籍卡第二节/第三节沟通记录 */
export type CardRecordKind = 'learning' | 'life'

export interface CardRecord {
  id: number
  studentId: string
  kind: CardRecordKind
  /** 时间 */
  recordTime: string
  location: string
  participants: string
  content: string
  createdAt: string
  createdBy?: string
}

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

export interface LearningState {
  level: LearningStateLevel
  color: 'ok' | 'warn' | 'risk' | 'gray' | 'accent'
}

export interface StateEvent {
  studentId: string
  date: string
  text: string
  fromLevel?: LearningStateLevel
  toLevel?: LearningStateLevel
}

export interface RuleMetrics {
  radar: RadarScores
  composite: number
  alerts: AlertHit[]
  state: LearningState
}

export interface StudentAiContext {
  student: {
    id: string
    name: string
    className: string
    status: EnrollmentStatus
    enrollDate: string
    note?: string
    tags?: string[]
    education?: string
    major?: string
    contracted?: string
    contractFeedback?: string
  }
  metrics: {
    radar: RadarScores
    composite: number
    state: LearningStateLevel
    alertsHit: string[]
    alertsDetail: AlertHit[]
  }
  recentLogs: Array<{
    date: string
    attendance: Attendance
    homework: HomeworkStatus
    hwScore: number | null
    classPerf: number
    comment: string
    activity: number
  }>
  /** 学籍卡学习态度 / 学勤沟通记录摘要 */
  cardRecords?: Array<{
    kind: string
    recordTime: string
    content: string
  }>
  stateHistory: Array<{ date: string; text: string }>
  analyzedAt: string
}

export interface AiProfileResult {
  summary: string
  behaviorTags: string[]
  learnerType: string
  communicationTips: string
  parentEngagementAdvice: string
  riskNarrative: string
  suggestedActions: string[]
  confidence: 'high' | 'medium' | 'low'
}

export interface AiProfileRecord extends AiProfileResult {
  id?: number
  studentId: string
  model: string
  promptVersion: string
  createdAt: string
}

export interface StudentDetail {
  student: Student
  metrics: RuleMetrics | null
  aiProfile: AiProfileRecord | null
}
