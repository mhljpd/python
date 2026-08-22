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
/** @deprecated 学籍状态已废弃，库表仍保留 NOT NULL，写入时一律用此占位 */
export const LEGACY_ENROLLMENT_STATUS = '在读' as const
export type EnrollmentStatus = typeof LEGACY_ENROLLMENT_STATUS
/** 学习状态（业务枚举）：正常/试听/流失/休学/毕业 */
export type LearningStateLevel =
  | '正常'
  | '试听'
  | '流失'
  | '毕业'
  | '休学'
export type Attendance = '出勤' | '迟到' | '请假' | '缺勤'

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
  /** 合并后的问卷快照（JSON 对象） */
  survey?: Record<string, unknown>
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
  /** 记录人类型：讲师 / 助教 / 班主任 / 教研组 */
  recorderType?: string
}

export interface DailyLog {
  studentId: string
  date: string
  weekday: string
  attendance: Attendance
  comment: string
  activity: number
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
  alerts: AlertHit[]
  state: LearningState
}

export interface StudentAiContext {
  student: {
    id: string
    name: string
    className: string
    enrollDate: string
    note?: string
    tags?: string[]
    education?: string
    major?: string
    contracted?: string
    contractFeedback?: string
    /** 学员答问卷合并后的调研数据（survey_json），注入供 AI 分析使用 */
    survey?: Record<string, unknown>
  }
  metrics: {
    state: LearningStateLevel
    alertsHit: string[]
    alertsDetail: AlertHit[]
  }
  recentLogs: Array<{
    date: string
    attendance: Attendance
    comment: string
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
  /** 教学难度分类：正常 / 特殊 */
  studentCategory: '正常' | '特殊'
  /** 教学应对策略 */
  teachingStrategy: string
  /** 付费倾向：正常 / 需关注 / 缴费困难 */
  paymentLevel: '正常' | '需关注' | '缴费困难'
  /** 缴费/签约判定依据 */
  paymentReason: string
  /** 付费转化应对策略 */
  paymentStrategy: string
  /** 按角色分工：班主任（签约与家长对接） */
  homeroomStrategy: string
  /** 讲师（教学） */
  instructorStrategy: string
  /** 助教（1对1教学） */
  assistantStrategy: string
}

export interface AiProfileRecord extends AiProfileResult {
  id?: number
  studentId: string
  model: string
  promptVersion: string
  createdAt: string
}

/** 班级分析中单名学生结果（含是否成功兜底） */
export interface ClassStudentResult extends AiProfileResult {
  id: string
  name: string
  /** 是否成功生成本次结果（LLM 缺失/非法时由后端兜底为 false） */
  ok: boolean
}

/** 班级级学员分析快照（一次一键分析的全班结果，入库留档） */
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

export interface StudentDetail {
  student: Student
  metrics: RuleMetrics | null
  aiProfile: AiProfileRecord | null
}

/* ============================= 内置问卷模块 ============================= */

/** 固定表单字段定义（后端下发，前端据此渲染） */
export interface SurveyField {
  key: string
  section: string
  /** 展示标签 */
  label: string
  type: 'text' | 'select' | 'number' | 'date' | 'textarea' | 'radio' | 'checkbox'
  options?: string[]
  required?: boolean
  /**
   * 条件显示：父字段等于某值 / 落在集合内时才展示。
   * 隐藏时不校验 required，提交时也不入库。
   */
  visibleWhen?: { key: string; equals?: string; in?: string[] }
  /** 与学籍档案重叠的字段名（合并时写入该档案列） */
  overlap?: string
  placeholder?: string
}

/** 问卷提交记录 */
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
