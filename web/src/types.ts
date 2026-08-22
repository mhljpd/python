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

export type EnrollmentStatus = '在读'
/** 学习状态（业务枚举）：正常/试听/流失/休学/毕业 */
export type LearningStateLevel =
  | '正常'
  | '试听'
  | '流失'
  | '毕业'
  | '休学'

/** 内置问卷字段定义 */
export interface SurveyField {
  key: string
  section: string
  label: string
  type: 'text' | 'select' | 'number' | 'date' | 'textarea' | 'radio' | 'checkbox'
  options?: string[]
  required?: boolean
  /** 条件显示：父字段匹配时才展示/必填 */
  visibleWhen?: { key: string; equals?: string; in?: string[] }
  overlap?: string
  placeholder?: string
}

export interface SurveyFormMeta {
  className: string
  title: string
  fields: SurveyField[]
}

export interface SurveySubmission {
  id: number
  className: string
  studentName: string
  data: Record<string, unknown>
  mergedStudentId?: string
  status: 'pending' | 'merged'
  submittedAt: string
  mergedAt?: string
}

export interface Student {
  id: string
  name: string
  gender: '男' | '女'
  age: number
  className: string
  enrollDate: string
  status?: EnrollmentStatus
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
  survey?: Record<string, unknown>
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
  /** 记录人类型：讲师 / 助教 / 班主任 / 教研组 */
  recorderType?: string
}

export interface PaginatedCardRecords {
  records: CardRecord[]
  total: number
}

export interface AlertHit {
  rule: string
  hit: boolean
  detail: string
}

export interface RuleMetrics {
  alerts: AlertHit[]
  state: { level: LearningStateLevel; color: string }
}

export type Attendance = '出勤' | '迟到' | '请假' | '缺勤'

export interface DailyLog {
  studentId: string
  date: string
  weekday: string
  attendance: Attendance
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
  studentCategory: '正常' | '特殊'
  teachingStrategy: string
  paymentLevel: '正常' | '需关注' | '缴费困难'
  paymentReason: string
  paymentStrategy: string
  homeroomStrategy: string
  instructorStrategy: string
  assistantStrategy: string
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
    | 'id'
    | 'name'
    | 'gender'
    | 'age'
    | 'className'
    | 'enrollDate'
    | 'tags'
    | 'note'
  >
  metrics: RuleMetrics | null
  /** 近 14 天请假/迟到明细 */
  anomalies: Array<{ date: string; attendance: string }>
  /** 签约流失风险：未签约且入学满 7 天（第 8 天起） */
  contractRisk: boolean
}

export interface StudentDetail {
  student: Student
  metrics: RuleMetrics | null
  aiProfile: AiProfile | null
  stateEvents: StateEvent[]
}

/** 班级分析中单名学生结果（含是否成功兜底） */
export interface ClassStudentResult extends Omit<AiProfile, 'id' | 'studentId' | 'model' | 'promptVersion' | 'createdAt'> {
  id: string
  name: string
  /** 是否成功生成本次结果（模型输出缺失/非法时后端兜底为 false） */
  ok: boolean
}

/** 班级级学员分析快照（一次一键分析的全班结果，后端入库留档） */
export interface ClassAnalysisSnapshot {
  className: string
  total: number
  ok: number
  generatedAt: string
  model: string
  promptVersion: string
  distribution: {
    studentCategory: { 正常: number; 特殊: number }
    paymentLevel: { 正常: number; 需关注: number; 缴费困难: number }
  }
  /* 重点风险名单：学习状态为流失，或付费倾向为缴费困难的学生 */
  riskStudents: Array<{ id: string; name: string; level: string }>
  students: ClassStudentResult[]
}

export interface ClassAnalysisRecord {
  id: number
  className: string
  snapshot: ClassAnalysisSnapshot
  createdAt: string
}

export interface Kpis {
  total: number
  trial: number
  normal: number
  risk: number
  graduated: number
  paused: number
}
