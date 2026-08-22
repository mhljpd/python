import {
  analyzeClassPortrait,
  analyzeStudentPortrait,
  type LlmClient,
} from './ai/analyze.js'
import { runRuleEngine } from './rules/engine.js'
import * as store from '../repos/store.js'
import { resolveLlmSettings } from '../config.js'
import type {
  AiProfileRecord,
  ClassAnalysisSnapshot,
  RuleMetrics,
  Student,
} from '../types.js'

export interface PipelineDeps {
  getLlm: () => LlmClient
}

export function onDailyLogsChanged(studentId: string): {
  metrics: RuleMetrics
  stateChanged: boolean
} {
  const student = store.getStudent(studentId)
  if (!student) throw new Error('学生不存在')

  const logs = store.listLogs(studentId, 21)
  const prevEvents = store.listStateEvents(studentId)
  const prevLevel = prevEvents[0]?.toLevel

  // 学习状态为手动标记，规则引擎保留当前值（默认「正常」），不因出勤自动覆盖；
  // 但签约后自动联动为「正常」：已签约 -> 学习状态自动置「正常」（学生仍可手动调整）
  const metrics = runRuleEngine(logs, store.getStudentState(studentId))
  const contractLinked = student.contracted === '是' && metrics.state.level !== '正常'
  if (contractLinked) {
    metrics.state = { level: '正常', color: 'ok' }
  }
  store.saveMetrics(studentId, metrics)

  const stateChanged = Boolean(prevLevel && prevLevel !== metrics.state.level)
  if (stateChanged || (!prevLevel && logs.length > 0)) {
    // 避免每次写日志都刷一条「初始」事件：仅状态变化，或首次有 metrics 且无历史时记一条
    if (stateChanged || prevEvents.length === 0) {
      store.appendStateEvent({
        studentId,
        date: new Date().toISOString().slice(0, 10),
        fromLevel: prevLevel,
        toLevel: metrics.state.level,
        text: contractLinked
          ? `签约完成，学习状态自动更新为「正常」`
          : prevLevel
            ? `学习状态由「${prevLevel}」变更为「${metrics.state.level}」：规则引擎自动评估`
            : `学习状态初始化为「${metrics.state.level}」：规则引擎自动评估`,
      })
    }
  }

  return { metrics, stateChanged }
}

export type AiRefreshStatus = 'ok' | 'skipped' | 'failed'

export async function refreshStudentPipeline(
  deps: PipelineDeps,
  studentId: string,
): Promise<{
  metrics: RuleMetrics
  ai: AiProfileRecord | null
  aiStatus: AiRefreshStatus
}> {
  // 保存学籍/日志仅重算规则指标，不自动触发 AI；AI 分析只能由手动「生成分析」触发
  const { metrics } = onDailyLogsChanged(studentId)
  return { metrics, ai: null, aiStatus: 'skipped' }
}

export async function runAiForStudent(
  deps: PipelineDeps,
  studentId: string,
): Promise<AiProfileRecord> {
  // 未配置大模型 Key 时不产出有效画像，也不造假数据
  if (!resolveLlmSettings().apiKey) {
    throw new Error('尚未配置分析 API Key，请先在「分析配置」中填写 DeepSeek 的 Key')
  }
  const student = store.getStudent(studentId)
  if (!student) throw new Error('学生不存在')
  const logs = store.listLogs(studentId, 21)
  const metrics = runRuleEngine(logs, store.getStudentState(studentId))
  store.saveMetrics(studentId, metrics)
  const stateHistory = store.listStateEvents(studentId)
  // 与 buildStudentAiContext 的截断设计保持一致：取最近 20 条沟通/学习记录
  const cardRecords = store.listCardRecords(studentId, undefined, 1, 20).records

  const record = await analyzeStudentPortrait({
    student,
    metrics,
    logs,
    stateHistory,
    cardRecords,
    llm: deps.getLlm(),
  })
  store.saveAiProfile(record)

  // AI 回写：学习者类型、沟通建议
  store.patchStudent(studentId, {
    personality: {
      type: record.learnerType,
      motivation: student.personality?.motivation?.trim() || '',
      communication: record.communicationTips,
    },
  })

  return record
}

/**
 * 班级级一键分析：把全班学生数据打包进一次 LLM 请求，一次性返回全班画像。
 * 逐学生回写 ai_profiles 与人格建议，并聚合生成班级快照入库（class_analyses）。
 */
export async function runAiForClass(
  deps: PipelineDeps,
  classStudents: Student[],
  createdBy?: string,
): Promise<ClassAnalysisSnapshot> {
  if (!resolveLlmSettings().apiKey) {
    throw new Error('尚未配置分析 API Key，请先在「分析配置」中填写 DeepSeek 的 Key')
  }

  // 预计算每位学生的上下文与指标
  const inputs = classStudents.map((student) => {
    const logs = store.listLogs(student.id, 21)
    const metrics = runRuleEngine(logs, store.getStudentState(student.id))
    store.saveMetrics(student.id, metrics)
    return {
      student,
      metrics,
      logs,
      stateHistory: store.listStateEvents(student.id),
      cardRecords: store.listCardRecords(student.id, undefined, 1, 20).records,
    }
  })

  const llm = deps.getLlm()
  const { map, model, promptVersion, generatedAt } = await analyzeClassPortrait({
    students: inputs,
    llm,
  })

  const distribution: ClassAnalysisSnapshot['distribution'] = {
    studentCategory: { 正常: 0, 特殊: 0 },
    paymentLevel: { 正常: 0, 需关注: 0, 缴费困难: 0 },
  }
  const riskStudents: ClassAnalysisSnapshot['riskStudents'] = []
  const students: ClassAnalysisSnapshot['students'] = []

  for (const input of inputs) {
    const s = input.student
    const res = map.get(s.id)

    if (res) {
      const record: AiProfileRecord = {
        ...res,
        studentId: s.id,
        model,
        promptVersion,
        createdAt: generatedAt,
      }
      store.saveAiProfile(record)
      store.patchStudent(s.id, {
        personality: {
          type: res.learnerType,
          motivation: s.personality?.motivation?.trim() || '',
          communication: res.communicationTips,
        },
      })
      distribution.studentCategory[res.studentCategory]++
      distribution.paymentLevel[res.paymentLevel]++
      if (res.paymentLevel === '缴费困难') {
        riskStudents.push({ id: s.id, name: s.name, level: '缴费困难' })
      }
      students.push({ id: s.id, name: s.name, ...res, ok: true })
    } else {
      students.push(store.fallbackClassStudent(s.id, s.name))
    }

    // 学习状态为流失的学生同样纳入风险名单（与 AI 结果无关的规则层风险）
    if (input.metrics.state.level === '流失' && !riskStudents.some((r) => r.id === s.id)) {
      riskStudents.push({ id: s.id, name: s.name, level: '流失' })
    }
  }

  const snapshot: ClassAnalysisSnapshot = {
    className: classStudents[0]?.className ?? '',
    total: inputs.length,
    ok: students.filter((s) => s.ok).length,
    generatedAt,
    model,
    promptVersion,
    distribution,
    riskStudents,
    students,
  }
  store.saveClassAnalysis(snapshot.className, snapshot, createdBy)
  return snapshot
}
