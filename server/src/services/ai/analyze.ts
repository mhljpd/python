import { buildStudentAiContext } from './context.js'
import {
  PROMPT_VERSION,
  SYSTEM_PROMPT,
  buildUserPrompt,
  parseAiProfileResult,
} from './prompt.js'
import type {
  AiProfileRecord,
  CardRecord,
  DailyLog,
  RuleMetrics,
  StateEvent,
  Student,
} from '../../types.js'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface LlmClient {
  chat(
    messages: ChatMessage[],
    opts?: { temperature?: number },
  ): Promise<{ text: string; model: string }>
}

function extractJson(text: string): unknown {
  const trimmed = text.trim()
  try {
    return JSON.parse(trimmed)
  } catch {
    const m = trimmed.match(/\{[\s\S]*\}/)
    if (!m) throw new Error('无法从模型输出解析 JSON')
    return JSON.parse(m[0])
  }
}

export async function analyzeStudentPortrait(input: {
  student: Student
  metrics: RuleMetrics
  logs: DailyLog[]
  stateHistory: StateEvent[]
  cardRecords?: CardRecord[]
  llm: LlmClient
}): Promise<AiProfileRecord> {
  const ctx = buildStudentAiContext({
    student: input.student,
    metrics: input.metrics,
    logs: input.logs,
    stateHistory: input.stateHistory,
    cardRecords: input.cardRecords,
  })

  const { text, model } = await input.llm.chat(
    [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserPrompt(ctx) },
    ],
    { temperature: 0.3 },
  )

  const parsed = parseAiProfileResult(extractJson(text))

  return {
    ...parsed,
    studentId: input.student.id,
    model,
    promptVersion: PROMPT_VERSION,
    createdAt: new Date().toISOString(),
  }
}

export function createOpenAiCompatibleClient(opts: {
  apiKey: string
  baseUrl: string
  model: string
}): LlmClient {
  return {
    async chat(messages, chatOpts) {
      const res = await fetch(`${opts.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${opts.apiKey}`,
        },
        body: JSON.stringify({
          model: opts.model,
          temperature: chatOpts?.temperature ?? 0.3,
          response_format: { type: 'json_object' },
          messages,
        }),
      })
      if (!res.ok) {
        throw new Error(`LLM HTTP ${res.status}: ${await res.text()}`)
      }
      const data = (await res.json()) as {
        choices: Array<{ message: { content: string } }>
      }
      return {
        text: data.choices[0]?.message?.content ?? '',
        model: opts.model,
      }
    },
  }
}

export function createMockLlmClient(): LlmClient {
  return {
    async chat(messages) {
      const user = messages.find((m) => m.role === 'user')?.content ?? ''
      let name = '该生'
      const nameMatch = user.match(/"name":\s*"([^"]+)"/)
      if (nameMatch) name = nameMatch[1]

      let state = '正常'
      const stateMatch = user.match(/"state":\s*"([^"]+)"/)
      if (stateMatch) state = stateMatch[1]

      return {
        model: 'mock-portrait',
        text: JSON.stringify({
          summary: `${name}近阶段学习数据已纳入评估。当前系统状态为「${state}」。建议结合出勤、作业与课堂表现持续观察（演示分析，未配置模型服务）。`,
          behaviorTags: ['数据驱动观察', '需持续跟踪', state === '正常' ? '状态平稳' : '需关注'],
          learnerType: '依据不足 · 建议结合课堂观察补充学习者类型',
          communicationTips: '以鼓励为主，针对异常日期做短沟通确认原因。',
          parentEngagementAdvice: '同步近两周出勤与作业提交情况，约定每日反馈。',
          riskNarrative:
            state === '正常'
              ? '当前未呈现高风险信号，维持常规教学节奏即可。'
              : `系统标记为「${state}」，请优先核对命中的预警规则并安排跟进。`,
          suggestedActions: ['核对本周出勤记录', '确认作业提交', '必要时家校电话沟通'],
          confidence: 'low',
        }),
      }
    },
  }
}
