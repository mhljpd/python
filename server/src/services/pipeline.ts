import {
  analyzeStudentPortrait,
  type LlmClient,
} from './ai/analyze.js'
import { runRuleEngine } from './rules/engine.js'
import * as store from '../repos/store.js'
import { resolveLlmSettings } from '../config.js'
import type {
  AiProfileRecord,
  LearningStateLevel,
  RuleMetrics,
} from '../types.js'

export interface PipelineDeps {
  getLlm: () => LlmClient
  getAiCooldownHours?: () => number
}

function hoursSince(iso: string): number {
  return (Date.now() - new Date(iso).getTime()) / 36e5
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

  const metrics = runRuleEngine(student, logs)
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
        text: prevLevel
          ? `学习状态由「${prevLevel}」变更为「${metrics.state.level}」：规则引擎自动评估`
          : `学习状态初始化为「${metrics.state.level}」：规则引擎自动评估`,
      })
    }
  }

  return { metrics, stateChanged }
}

export async function shouldRunAi(
  deps: PipelineDeps,
  studentId: string,
  opts: {
    force?: boolean
    stateChanged?: boolean
    stateLevel?: LearningStateLevel
  },
): Promise<boolean> {
  if (opts.force) return true
  const cooldown = deps.getAiCooldownHours?.() ?? 24
  const latest = store.getLatestAiProfile(studentId)

  if (
    opts.stateChanged &&
    (opts.stateLevel === '预警' || opts.stateLevel === '流失风险')
  ) {
    return true
  }

  if (!latest) return true
  return hoursSince(latest.createdAt) >= cooldown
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
  const metrics = runRuleEngine(student, logs)
  store.saveMetrics(studentId, metrics)
  const stateHistory = store.listStateEvents(studentId)
  const cardRecords = store.listCardRecords(studentId)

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

export type AiRefreshStatus = 'ok' | 'skipped' | 'failed'

export async function refreshStudentPipeline(
  deps: PipelineDeps,
  studentId: string,
  opts?: { forceAi?: boolean },
): Promise<{
  metrics: RuleMetrics
  ai: AiProfileRecord | null
  aiStatus: AiRefreshStatus
}> {
  const { metrics, stateChanged } = onDailyLogsChanged(studentId)

  const run = await shouldRunAi(deps, studentId, {
    force: opts?.forceAi,
    stateChanged,
    stateLevel: metrics.state.level,
  })

  if (!run) return { metrics, ai: null, aiStatus: 'skipped' }

  try {
    const ai = await runAiForStudent(deps, studentId)
    return { metrics, ai, aiStatus: 'ok' }
  } catch (err) {
    console.error('AI analyze failed:', err)
    return { metrics, ai: null, aiStatus: 'failed' }
  }
}
